using System.Text.Json;

static class ConfigurationAudit
{
    private const int MaxBytes = 64 * 1024;
    private static readonly HashSet<string> SensitiveNames = new(StringComparer.OrdinalIgnoreCase)
    {
        "password", "apiKey", "clientSecret", "accessToken", "privateKey"
    };

    public static async Task<IResult> Analyze(
        HttpRequest request, string projectName, CancellationToken cancellationToken)
    {
        projectName = projectName.Trim();
        if (projectName.Length is 0 or > 100)
        {
            return Results.BadRequest(new { message = "Saisis un nom de projet de 1 à 100 caractères." });
        }

        if (!request.HasJsonContentType())
        {
            return Results.BadRequest(new { message = "Envoie un fichier JSON." });
        }

        var buffer = new byte[MaxBytes + 1];
        var length = await request.Body.ReadAtLeastAsync(
            buffer, buffer.Length, false, cancellationToken);
        if (length > MaxBytes)
        {
            return Results.Json(new { message = "Le fichier dépasse 64 Kio." }, statusCode: 413);
        }

        try
        {
            var start = buffer.AsSpan(0, length).StartsWith(new byte[] { 0xEF, 0xBB, 0xBF }) ? 3 : 0;
            using var document = JsonDocument.Parse(buffer.AsMemory(start, length - start));
            if (document.RootElement.ValueKind != JsonValueKind.Object)
            {
                return Results.BadRequest(new { message = "Le fichier doit contenir un objet JSON." });
            }

            AuditFinding[] findings = HasSensitiveValue(document.RootElement)
                ? [new(
                    "Valeur sensible potentiellement stockée dans la configuration",
                    "Élevée",
                    "Fichier JSON fourni",
                    "Retirer la valeur du fichier et la gérer avec une variable d’environnement ou un gestionnaire de secrets.")]
                : [];
            return Results.Ok(new DemoReport(projectName, findings));
        }
        catch (JsonException)
        {
            return Results.BadRequest(new { message = "Le fichier contient du JSON invalide." });
        }
    }

    private static bool HasSensitiveValue(JsonElement element) => element.ValueKind switch
    {
        JsonValueKind.Object => element.EnumerateObject().Any(property =>
            (SensitiveNames.Contains(property.Name) &&
             property.Value.ValueKind == JsonValueKind.String &&
             !string.IsNullOrWhiteSpace(property.Value.GetString())) ||
            HasSensitiveValue(property.Value)),
        JsonValueKind.Array => element.EnumerateArray().Any(HasSensitiveValue),
        _ => false
    };
}
