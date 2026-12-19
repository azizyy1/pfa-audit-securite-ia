
using System.Text;
using System.Text.RegularExpressions;

static class SourceCodeAudit
{
    private const int MaxBytes = 256 * 1024;
    private const int MaxFindings = 20;

    private static readonly HashSet<string> Extensions =
        new(StringComparer.OrdinalIgnoreCase)
        {
            ".cs", ".java", ".js", ".jsx",
            ".ts", ".tsx", ".py", ".php"
        };

    private static readonly (
        string Pattern,
        string Title,
        string Severity,
        string Recommendation
    )[] Rules =
    [
        (
            """\b(?:password|api[_-]?key|client[_-]?secret|access[_-]?token)\s*[:=]\s*["'][^"']+["']""",
            "Secret potentiellement codé en dur",
            "Élevée",
            "Utiliser une variable d’environnement ou un gestionnaire de secrets."
        ),

        (
            """DangerousAcceptAnyServerCertificateValidator|ServerCertificateCustomValidationCallback\s*=\s*.*=>\s*true|verify\s*=\s*False|rejectUnauthorized\s*:\s*false""",
            "Validation TLS potentiellement désactivée",
            "Élevée",
            "Activer la validation des certificats TLS."
        ),

        (
            """\bMD5\s*\.\s*(?:Create|HashData)\s*\(|hashlib\.md5\s*\(|\bmd5\s*\(""",
            "Utilisation potentielle de MD5",
            "Moyenne",
            "Vérifier le contexte cryptographique et sélectionner un algorithme adapté."
        ),

        (
            """(?:MessageDigest\.getInstance|createHash)\s*\(\s*["'](?:MD5|SHA-?1)["']""",
            "Algorithme de hachage potentiellement faible",
            "Moyenne",
            "Éviter les algorithmes faibles pour les usages de sécurité."
        )
    ];

    public static async Task<IResult> Analyze(
        HttpRequest request,
        string projectName,
        string fileName,
        IConfiguration configuration,
        CancellationToken cancellationToken)
    {
        projectName = projectName.Trim();
        fileName = Path.GetFileName(fileName).Trim();

        if (projectName.Length is 0 or > 100)
        {
            return Results.BadRequest(new
            {
                message = "Nom du projet invalide."
            });
        }

        if (fileName.Length is 0 or > 150 ||
            !Extensions.Contains(
                Path.GetExtension(fileName)))
        {
            return Results.BadRequest(new
            {
                message = "Type de fichier non autorisé."
            });
        }

        if (request.ContentLength > MaxBytes)
        {
            return Results.Json(new
            {
                message = "Le fichier dépasse 256 Kio."
            }, statusCode: 413);
        }

        var buffer = new byte[MaxBytes + 1];

        var length = await request.Body.ReadAtLeastAsync(
            buffer,
            buffer.Length,
            false,
            cancellationToken);

        if (length > MaxBytes)
        {
            return Results.Json(new
            {
                message = "Le fichier dépasse 256 Kio."
            }, statusCode: 413);
        }

        string source;

        try
        {
            source = new UTF8Encoding(false, true)
                .GetString(buffer, 0, length)
                .TrimStart('\uFEFF');
        }
        catch (DecoderFallbackException)
        {
            return Results.BadRequest(new
            {
                message = "Le fichier doit être encodé en UTF-8."
            });
        }

        if (string.IsNullOrWhiteSpace(source) ||
            source.Contains('\0'))
        {
            return Results.BadRequest(new
            {
                message = "Fichier vide ou invalide."
            });
        }

        var findings = new List<AuditFinding>();
        var language = Path.GetExtension(fileName)
    .ToLowerInvariant() switch
        {
            ".cs" => "C#",
            ".java" => "Java",
            ".js" or ".jsx" => "JavaScript",
            ".ts" or ".tsx" => "TypeScript",
            ".py" => "Python",
            ".php" => "PHP",
            _ => "Non déterminé"
        };

        var lines = source.Split('\n');

        for (int i = 0; i < lines.Length; i++)
        {
            cancellationToken.ThrowIfCancellationRequested();

            foreach (var rule in Rules)
            {
                if (!Regex.IsMatch(
                    lines[i],
                    rule.Pattern,
                    RegexOptions.IgnoreCase,
                    TimeSpan.FromMilliseconds(100)))
                {
                    continue;
                }

                findings.Add(new AuditFinding(
                    rule.Title,
                    rule.Severity,
                    $"{fileName} — Ligne {i + 1}",
                    rule.Recommendation
                ));

                if (findings.Count >= MaxFindings)
                    break;
            }

            if (findings.Count >= MaxFindings)
                break;
        }

        var results = new List<AuditFinding>();
        bool fallback = false;

        var recommendations =
            new Dictionary<string, string>();

        foreach (var finding in findings)
        {
            cancellationToken.ThrowIfCancellationRequested();

            if (!recommendations.TryGetValue(
                finding.Title, out var recommendation))
            {
                try
                {
                    // Aucun extrait du code source ni secret
                    // n'est envoyé à Microsoft Foundry.
                    recommendation =
                        await FoundryService.RecommendAsync(
                            finding with
                            {
                                Location = $"Fichier de code source en {language}. " +
           $"Proposer un exemple de correction en {language}."
                            },
                            configuration,
                            cancellationToken);
                }
                catch (Exception)
                    when (!cancellationToken.IsCancellationRequested)
                {
                    recommendation = finding.Recommendation;
                    fallback = true;
                }

                recommendations[finding.Title] =
                    recommendation;
            }

            results.Add(finding with
            {
                Recommendation = recommendation
            });
        }

        var summary = findings.Count == 0
            ? "Aucun constat relevé par les règles SAST actuelles."
            : fallback
                ? "Analyse SAST terminée. Recommandations locales de secours utilisées pour les appels IA échoués."
                : "Analyse SAST terminée. Recommandations générées via Microsoft Foundry.";

        if (findings.Count >= MaxFindings)
        {
            summary += " Analyse limitée à 20 constats.";
        }

        summary += " Résultats heuristiques à vérifier manuellement.";

        return Results.Ok(new SourceCodeReport(
            projectName,
            fileName,
            results.ToArray(),
            summary
        ));
    }
}

record SourceCodeReport(
    string ProjectName,
    string FileName,
    AuditFinding[] Findings,
    string Summary
);
