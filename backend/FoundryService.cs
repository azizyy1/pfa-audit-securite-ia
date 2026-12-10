using System.Net.Http.Json;
using System.Text.Json;

static class FoundryService
{
    private static readonly HttpClient Client = new()
    {
        Timeout = TimeSpan.FromSeconds(30)
    };

    public static async Task<string> RecommendAsync(
        AuditFinding finding,
        IConfiguration configuration,
        CancellationToken cancellationToken)
    {
        var endpoint = configuration["Foundry:Endpoint"];
        var apiKey = configuration["Foundry:ApiKey"];
        var deployment = configuration["Foundry:Deployment"];

        if (string.IsNullOrWhiteSpace(endpoint) ||
            string.IsNullOrWhiteSpace(apiKey) ||
            string.IsNullOrWhiteSpace(deployment))
        {
            throw new InvalidOperationException(
                "Configuration Foundry manquante.");
        }

        using var request = new HttpRequestMessage(
            HttpMethod.Post,
            $"{endpoint.TrimEnd('/')}/openai/v1/chat/completions");

        request.Headers.Add("api-key", apiKey);

        request.Content = JsonContent.Create(new
        {
            model = deployment,
            messages = new[]
            {
                new
                {
                    role = "system",
                    content = "Tu es un expert en cybersécurité. " +
                              "Propose une correction défensive, " +
                              "concrète et concise en français. " +
                              "Base-toi uniquement sur le constat fourni."
                },
                new
                {
                    role = "user",
                    content = $"Constat : {finding.Title}\n" +
                              $"Gravité : {finding.Severity}\n" +
                              $"Emplacement : {finding.Location}"
                }
            }
        });

        using var response = await Client.SendAsync(
            request, cancellationToken);

        response.EnsureSuccessStatusCode();

        using var json = JsonDocument.Parse(
            await response.Content.ReadAsStringAsync(
                cancellationToken));

        return json.RootElement
            .GetProperty("choices")[0]
            .GetProperty("message")
            .GetProperty("content")
            .GetString() ?? finding.Recommendation;
    }
}