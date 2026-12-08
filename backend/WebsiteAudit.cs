using System.Net;
using System.Net.Sockets;

static class WebsiteAudit
{
    private static readonly HttpClient Client = new(new SocketsHttpHandler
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

    public static async Task<IResult> Analyze(
        WebsiteAuditRequest input, IConfiguration configuration, CancellationToken cancellationToken)
    {
        if (input.Url is not { Length: > 0 and <= 2048 } ||
            !Uri.TryCreate(input.Url.Trim(), UriKind.Absolute, out var url) ||
            url.Scheme is not ("http" or "https") || !url.IsDefaultPort ||
            url.HostNameType != UriHostNameType.Dns || url.UserInfo.Length != 0 ||
            url.Query.Length != 0 || url.Fragment.Length != 0)
        {
            return Results.BadRequest(new { message = "Saisis une URL publique HTTP ou HTTPS sans identifiants, paramètres ni fragment." });
        }

        var allowedHosts = configuration["WebsiteAudit:AllowedHosts"]?.Split(
            ',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries) ?? [];
        if (!allowedHosts.Contains(url.IdnHost, StringComparer.OrdinalIgnoreCase))
        {
            return Results.Json(new { message = "Ce domaine doit être autorisé dans la configuration du serveur." }, statusCode: 403);
        }

        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, url);
            request.Headers.UserAgent.ParseAdd("PFA-WebsiteAudit/1.0");
            using var response = await Client.SendAsync(
                request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);

            var status = (int)response.StatusCode;
            if (status is >= 300 and < 400)
            {
                var target = response.Headers.Location;
                var upgradesToHttps = target?.IsAbsoluteUri == true && target.Scheme == "https";
                var message = upgradesToHttps
                    ? "Redirection vers HTTPS observée. Soumets directement la page HTTPS pour vérifier ses en-têtes."
                    : "Redirection observée. Soumets directement l’URL de destination autorisée.";
                return Results.Ok(new WebsiteReport(url.AbsoluteUri, [], message));
            }

            if (!response.IsSuccessStatusCode)
            {
                return Results.Json(new { message = $"Le site a répondu HTTP {status}. Vérifie l’URL et sélectionne une page publique accessible." }, statusCode: 422);
            }

            var findings = CheckHeaders(url, response);
            return Results.Ok(new WebsiteReport(url.AbsoluteUri, findings,
                $"Réponse HTTP {status}. Vérification limitée à HTTPS, HSTS et CSP pour les pages HTML."));
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return Results.Json(new { message = "Le site a mis trop de temps à répondre." }, statusCode: 504);
        }
        catch (HttpRequestException)
        {
            return Results.Json(new { message = "Connexion impossible. Vérifie que le domaine est public, accessible et que son certificat HTTPS est valide." }, statusCode: 502);
        }
    }

    public static IResult Demo()
    {
        using var response = new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent("", System.Text.Encoding.UTF8, "text/html")
        };
        var sampleUrl = new Uri("https://demo.example/");
        return Results.Ok(new WebsiteReport("Site de démonstration", CheckHeaders(sampleUrl, response),
            "Réponse HTTP 200 simulée. Aucun site externe n’a été contacté."));
    }

    private static AuditFinding[] CheckHeaders(Uri url, HttpResponseMessage response)
    {
        var findings = new List<AuditFinding>();
        if (url.Scheme == "http")
        {
            findings.Add(new("Page servie en HTTP", "Élevée", "Connexion HTTP",
                "Active TLS et configure une redirection 301 ou 308 vers la même page en HTTPS. Relance l’audit sur les deux URL pour vérifier la redirection et la réponse HTTPS."));
        }
        else if (!response.Headers.Contains("Strict-Transport-Security"))
        {
            findings.Add(new("En-tête HSTS absent", "Moyenne", "Strict-Transport-Security",
                "Après avoir vérifié que HTTPS fonctionne sur le domaine, ajoute Strict-Transport-Security: max-age=86400 aux réponses HTTPS. Relance l’audit sur la même page pour vérifier sa présence."));
        }

        if (response.Content.Headers.ContentType?.MediaType == "text/html" &&
            !response.Headers.Contains("Content-Security-Policy"))
        {
            findings.Add(new("Politique CSP absente", "Moyenne", "Content-Security-Policy",
                "Recense les origines utilisées par la page. Teste une politique avec Content-Security-Policy-Report-Only, puis applique la politique validée avec Content-Security-Policy. Relance l’audit et vérifie que la page fonctionne toujours."));
        }
        return findings.ToArray();
    }

    private static async ValueTask<Stream> ConnectPublicAsync(
        SocketsHttpConnectionContext context, CancellationToken cancellationToken)
    {
        var addresses = await Dns.GetHostAddressesAsync(context.DnsEndPoint.Host,
            AddressFamily.InterNetwork, cancellationToken);
        var address = addresses.FirstOrDefault(IsPublicIpv4)
            ?? throw new HttpRequestException("Aucune adresse IPv4 publique disponible.");
        var socket = new Socket(AddressFamily.InterNetwork, SocketType.Stream, ProtocolType.Tcp);
        try
        {
            await socket.ConnectAsync(new IPEndPoint(address, context.DnsEndPoint.Port), cancellationToken);
            return new NetworkStream(socket, ownsSocket: true);
        }
        catch
        {
            socket.Dispose();
            throw;
        }
    }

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
            !(first == 192 && (second is 168 or 0 || (second == 88 && third == 99))) &&
            !(first == 198 && (second is 18 or 19 || (second == 51 && third == 100))) &&
            !(first == 203 && second == 0 && third == 113);
    }
}

record WebsiteAuditRequest(string? Url);
record WebsiteReport(string ProjectName, AuditFinding[] Findings, string Summary);
