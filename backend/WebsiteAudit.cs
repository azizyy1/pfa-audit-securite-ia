
using System.Net;
using System.Net.Sockets;

static class WebsiteAudit
{
    private static readonly HttpClient Client = new(
        new SocketsHttpHandler
        {
            AllowAutoRedirect = false,
            UseCookies = false,
            UseProxy = false,
            MaxResponseHeadersLength = 32,
            MaxConnectionsPerServer = 4,
            ConnectCallback = ConnectPublicAsync
        })
    {
        Timeout = TimeSpan.FromSeconds(8)
    };

    private static readonly HttpClient LocalClient = new(
        new HttpClientHandler
        {
            AllowAutoRedirect = false,
            UseCookies = false,
            UseProxy = false,
            MaxResponseHeadersLength = 32
        })
    {
        Timeout = TimeSpan.FromSeconds(8)
    };

    // Audit d'un site web
    public static async Task<IResult> Analyze(
        WebsiteAuditRequest input,
        IConfiguration configuration,
        CancellationToken cancellationToken)
    {
        if (input.Url is not { Length: > 0 and <= 2048 } ||
            !Uri.TryCreate(
                input.Url.Trim(),
                UriKind.Absolute,
                out var url))
        {
            return Results.BadRequest(new
            {
                message = "URL invalide."
            });
        }

        var projectName = input.ProjectName?.Trim();

        if (projectName is { Length: > 100 })
        {
            return Results.BadRequest(new
            {
                message = "Le nom dépasse 100 caractères."
            });
        }

        if (string.IsNullOrWhiteSpace(projectName))
        {
            projectName = url.AbsoluteUri;
        }

        // Autorisation spécifique des tests locaux
        var isLocalTest =
            configuration.GetValue<bool>("WebsiteAudit:AllowLocalTest") &&
            url.AbsoluteUri == "http://127.0.0.1:8081/";

        if (!isLocalTest &&
            (url.Scheme is not ("http" or "https") ||
             !url.IsDefaultPort ||
             url.HostNameType != UriHostNameType.Dns ||
             url.UserInfo.Length != 0 ||
             url.Query.Length != 0 ||
             url.Fragment.Length != 0))
        {
            return Results.BadRequest(new
            {
                message = "URL non autorisée."
            });
        }

        // Vérification des domaines autorisés
        var allowedHosts =
            configuration["WebsiteAudit:AllowedHosts"]?.Split(
                ',',
                StringSplitOptions.RemoveEmptyEntries |
                StringSplitOptions.TrimEntries) ?? [];

        if (!isLocalTest &&
            !allowedHosts.Contains(
                url.IdnHost,
                StringComparer.OrdinalIgnoreCase))
        {
            return Results.Json(new
            {
                message =
                    "Ce domaine doit être autorisé dans la configuration du serveur."
            }, statusCode: 403);
        }

        try
        {
            using var request = new HttpRequestMessage(
                HttpMethod.Get, url);

            request.Headers.UserAgent.ParseAdd(
                "PFA-WebsiteAudit/1.0");

            var client = isLocalTest ? LocalClient : Client;

            using var response = await client.SendAsync(
                request,
                HttpCompletionOption.ResponseHeadersRead,
                cancellationToken);

            var status = (int)response.StatusCode;

            // Gestion des redirections
            if (status is >= 300 and < 400)
            {
                var target = response.Headers.Location;

                var upgradesToHttps =
                    target?.IsAbsoluteUri == true &&
                    target.Scheme == "https";

                var message = upgradesToHttps
                    ? "Redirection vers HTTPS observée."
                    : "Redirection observée vers une autre page.";

                return Results.Ok(new WebsiteReport(
                    projectName,
                    [],
                    message,
                    url.AbsoluteUri));
            }

            if (!response.IsSuccessStatusCode)
            {
                return Results.Json(new
                {
                    message = $"Le site a répondu HTTP {status}."
                }, statusCode: 422);
            }

            // Détection des problèmes de sécurité
            var findings = CheckHeaders(url, response);

            // Génération des recommandations par IA
            var report = await GenerateRecommendationsAsync(
                projectName,
                findings,
                $"Réponse HTTP {status}.",
                configuration,
                cancellationToken);

            return Results.Ok(report with
            {
                TargetUrl = url.AbsoluteUri
            });
        }
        catch (OperationCanceledException)
            when (!cancellationToken.IsCancellationRequested)
        {
            return Results.Json(new
            {
                message = "Le site a mis trop de temps à répondre."
            }, statusCode: 504);
        }
        catch (HttpRequestException)
        {
            return Results.Json(new
            {
                message =
                    "Connexion impossible. Vérifie que le site est démarré et accessible."
            }, statusCode: 502);
        }
    }

    // Mode démonstration
    public static async Task<IResult> Demo(
        IConfiguration configuration,
        CancellationToken cancellationToken)
    {
        using var response =
            new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(
                    "",
                    System.Text.Encoding.UTF8,
                    "text/html")
            };

        var sampleUrl = new Uri("https://demo.example/");

        var findings = CheckHeaders(sampleUrl, response);

        var report = await GenerateRecommendationsAsync(
            "Site de démonstration",
            findings,
            "Réponse HTTP simulée.",
            configuration,
            cancellationToken);

        return Results.Ok(report);
    }

    // Intégration Microsoft Foundry
    private static async Task<WebsiteReport>
        GenerateRecommendationsAsync(
            string projectName,
            AuditFinding[] findings,
            string summary,
            IConfiguration configuration,
            CancellationToken cancellationToken)
    {
        var recommendations = new List<AuditFinding>();
        var foundryAvailable = true;

        foreach (var finding in findings)
        {
            try
            {
                var recommendation =
                    await FoundryService.RecommendAsync(
                        finding,
                        configuration,
                        cancellationToken);

                recommendations.Add(finding with
                {
                    Recommendation = recommendation
                });
            }
            catch (Exception)
                when (!cancellationToken.IsCancellationRequested)
            {
                foundryAvailable = false;

                // Recommandation locale en cas d'erreur Azure
                recommendations.Add(finding);
            }
        }

        if (findings.Length == 0)
        {
            summary +=
                " Aucun problème détecté par les règles actuelles.";
        }
        else if (foundryAvailable)
        {
            summary +=
                " Recommandations générées via Microsoft Foundry.";
        }
        else
        {
            summary +=
                " Erreur Foundry : recommandations locales utilisées en secours pour les appels échoués.";
        }

        return new WebsiteReport(
            projectName,
            recommendations.ToArray(),
            summary);
    }

    // Module de détection basé sur des règles

    private static AuditFinding[] CheckHeaders(
        Uri url,
        HttpResponseMessage response)
    {
        var findings = new List<AuditFinding>();

        var isHtml = string.Equals(
            response.Content.Headers.ContentType?.MediaType,
            "text/html",
            StringComparison.OrdinalIgnoreCase);

        // 1. HTTPS
        if (url.Scheme == "http")
        {
            findings.Add(new AuditFinding(
                "Page servie en HTTP",
                url.IsLoopback ? "Faible" : "Élevée",
                url.IsLoopback
                    ? "Connexion HTTP locale (développement)"
                    : "Connexion HTTP",
                "Configurer HTTPS avant la mise en production."
            ));
        }

        // 2. HSTS
        else if (!response.Headers.Contains(
            "Strict-Transport-Security"))
        {
            findings.Add(new AuditFinding(
                "En-tête HSTS absent",
                "Moyenne",
                "Strict-Transport-Security",
                "Configurer progressivement HSTS après validation de HTTPS."
            ));
        }

        // 3. Content-Security-Policy
        if (isHtml && !response.Headers.Contains(
            "Content-Security-Policy"))
        {
            findings.Add(new AuditFinding(
                "Politique CSP absente",
                "Moyenne",
                "Content-Security-Policy",
                "Tester une politique CSP adaptée à l'application."
            ));
        }

        // 4. Protection contre le clickjacking
        var hasFrameProtection =
            response.Headers.TryGetValues(
                "X-Frame-Options", out var frameOptions)
            && frameOptions.Any(value =>
                value.Equals("DENY",
                    StringComparison.OrdinalIgnoreCase) ||
                value.Equals("SAMEORIGIN",
                    StringComparison.OrdinalIgnoreCase));

        var hasFrameAncestors =
            response.Headers.TryGetValues(
                "Content-Security-Policy", out var policies)
            && policies.Any(policy =>
                policy.Split(';').Any(directive =>
                    directive.TrimStart().StartsWith(
                        "frame-ancestors ",
                        StringComparison.OrdinalIgnoreCase)));

        if (isHtml && !hasFrameProtection && !hasFrameAncestors)
        {
            findings.Add(new AuditFinding(
                "Protection anti-clickjacking absente",
                "Moyenne",
                "X-Frame-Options / CSP frame-ancestors",
                "Définir une politique frame-ancestors adaptée."
            ));
        }

        // 5. Protection contre le MIME sniffing
        var hasNoSniff =
            response.Headers.TryGetValues(
                "X-Content-Type-Options", out var contentOptions)
            && contentOptions.Any(value =>
                value.Trim().Equals(
                    "nosniff",
                    StringComparison.OrdinalIgnoreCase));

        if (!hasNoSniff)
        {
            findings.Add(new AuditFinding(
                "Protection MIME nosniff absente",
                "Faible",
                "X-Content-Type-Options",
                "Configurer X-Content-Type-Options: nosniff."
            ));
        }

        // 6. Referrer-Policy
        if (isHtml &&
            !response.Headers.Contains("Referrer-Policy"))
        {
            findings.Add(new AuditFinding(
                "Politique Referrer-Policy absente",
                "Faible",
                "Referrer-Policy",
                "Définir explicitement une politique de référent adaptée."
            ));
        }


        // Analyse des cookies de session

        if (response.Headers.TryGetValues(
            "Set-Cookie", out var cookies))
        {
            foreach (var cookie in cookies)
            {
                var parts = cookie.Split(';');
                var separator = parts[0].IndexOf('=');

                if (separator <= 0)
                    continue;

                var cookieName =
                    parts[0][..separator].Trim();

                var isSessionCookie =
                    cookieName.Contains(
                        "session",
                        StringComparison.OrdinalIgnoreCase) ||
                    cookieName.Contains(
                        "auth",
                        StringComparison.OrdinalIgnoreCase) ||
                    cookieName.Contains(
                        "identity",
                        StringComparison.OrdinalIgnoreCase) ||
                    cookieName.Contains(
                        "token",
                        StringComparison.OrdinalIgnoreCase);

                if (!isSessionCookie)
                    continue;

                var attributes = parts
                    .Skip(1)
                    .Select(part => part.Trim())
                    .ToArray();

                var hasSecure = attributes.Any(attribute =>
                    attribute.Equals(
                        "Secure",
                        StringComparison.OrdinalIgnoreCase));

                var hasHttpOnly = attributes.Any(attribute =>
                    attribute.Equals(
                        "HttpOnly",
                        StringComparison.OrdinalIgnoreCase));

                var sameSite = attributes
                    .Select(attribute => attribute.Split('=', 2))
                    .FirstOrDefault(pair =>
                        pair.Length == 2 &&
                        pair[0].Trim().Equals(
                            "SameSite",
                            StringComparison.OrdinalIgnoreCase));

                var sameSiteValue =
                    sameSite?[1].Trim();

                // Controle Secure

                if (!hasSecure && url.Scheme == "https")
                {
                    findings.Add(new AuditFinding(
                        "Cookie de session sans Secure",
                        "Moyenne",
                        "Set-Cookie - Secure",
                        "Activer Secure pour les cookies de session."
                    ));
                }

                // Controle HttpOnly

                if (!hasHttpOnly)
                {
                    findings.Add(new AuditFinding(
                        "Cookie de session sans HttpOnly",
                        "Moyenne",
                        "Set-Cookie - HttpOnly",
                        "Verifier le role du cookie et activer HttpOnly pour les cookies de session."
                    ));
                }

                // Controle SameSite

                if (string.IsNullOrWhiteSpace(sameSiteValue))
                {
                    findings.Add(new AuditFinding(
                        "Attribut SameSite non explicite",
                        "Faible",
                        "Set-Cookie - SameSite",
                        "Definir une politique SameSite adaptee."
                    ));
                }
                else if (sameSiteValue.Equals(
                    "None",
                    StringComparison.OrdinalIgnoreCase)
                    && !hasSecure)
                {
                    findings.Add(new AuditFinding(
                        "Cookie SameSite=None sans Secure",
                        "Moyenne",
                        "Set-Cookie - SameSite / Secure",
                        "Associer SameSite=None a Secure lorsque necessaire."
                    ));
                }
            }
        }

        return findings.Distinct().ToArray();
    }


    // Connexion sécurisée aux domaines publics
    private static async ValueTask<Stream> ConnectPublicAsync(
        SocketsHttpConnectionContext context,
        CancellationToken cancellationToken)
    {
        var addresses = await Dns.GetHostAddressesAsync(
            context.DnsEndPoint.Host,
            AddressFamily.InterNetwork,
            cancellationToken);

        var address = addresses.FirstOrDefault(IsPublicIpv4)
            ?? throw new HttpRequestException(
                "Aucune adresse IPv4 publique disponible.");

        var socket = new Socket(
            AddressFamily.InterNetwork,
            SocketType.Stream,
            ProtocolType.Tcp);

        try
        {
            await socket.ConnectAsync(
                new IPEndPoint(
                    address,
                    context.DnsEndPoint.Port),
                cancellationToken);

            return new NetworkStream(
                socket,
                ownsSocket: true);
        }
        catch
        {
            socket.Dispose();
            throw;
        }
    }

    // Protection contre les connexions aux réseaux privés
    private static bool IsPublicIpv4(IPAddress address)
    {
        var bytes = address.GetAddressBytes();

        var first = bytes[0];
        var second = bytes[1];
        var third = bytes[2];

        return first is > 0 and < 224 and not (10 or 127) &&
            !(first == 100 && second is >= 64 and <= 127) &&
            !(first == 169 && second == 254) &&
            !(first == 172 && second is >= 16 and <= 31) &&
            !(first == 192 &&
                (second is 168 or 0 ||
                 (second == 88 && third == 99))) &&
            !(first == 198 &&
                (second is 18 or 19 ||
                 (second == 51 && third == 100))) &&
            !(first == 203 && second == 0 && third == 113);
    }
}

record WebsiteAuditRequest(string? Url, string? ProjectName = null);

record WebsiteReport(
    string ProjectName,
    AuditFinding[] Findings,
    string Summary,
    string? TargetUrl = null
);
