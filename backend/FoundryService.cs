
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
        // Configuration Microsoft Foundry
        var endpoint = configuration["Foundry:Endpoint"];
        var apiKey = configuration["Foundry:ApiKey"];
        var deployment = configuration["Foundry:Deployment"];

        if (string.IsNullOrWhiteSpace(endpoint) ||
            string.IsNullOrWhiteSpace(apiKey) ||
            string.IsNullOrWhiteSpace(deployment))
        {
            throw new InvalidOperationException(
                "Configuration Microsoft Foundry manquante.");
        }

        // Création de la requête HTTP
        using var request = new HttpRequestMessage(
            HttpMethod.Post,
            $"{endpoint.TrimEnd('/')}/openai/v1/chat/completions");

        request.Headers.Add("api-key", apiKey);

        // Configuration du modèle et du prompt
        request.Content = JsonContent.Create(new
        {
            model = deployment,
            temperature = 0.2,
            max_tokens = 1000,

            messages = new[]
            {
                new
                {
                    role = "system",

                    content = """
                    Tu es un expert en cybersécurité applicative.

                    Analyse le constat de sécurité fourni par le
                    moteur de détection et rédige une recommandation
                    professionnelle en français.

                    Respecte obligatoirement cette structure :

                    1. DESCRIPTION
                    Explique le problème détecté.

                    2. RISQUE
                    Explique les conséquences potentielles.

                    3. SOLUTION
                    Propose une correction concrète et adaptée.

                    4. EXEMPLE DE CORRECTION
                    Donne un exemple de configuration ou de code
                    défensif adapté au problème.

                    5. VERIFICATION
                    Explique comment vérifier que la correction
                    fonctionne correctement.

                    Consignes :

                    - Tiens compte du contexte de développement
                      ou de production.
                    - Distingue les risques potentiels des
                      vulnérabilités confirmées.
                    - N'invente aucun résultat de détection.
                    - Ne suppose pas une technologie non précisée.
                    - Indique les hypothèses techniques nécessaires.
                    - Propose uniquement des corrections défensives.
                    - Utilise du texte simple, sans balises Markdown.
                    - Reste précis, professionnel et concis.
                    """
                },

                new
                {
                    role = "user",

                    content = $"""
                    Analyse le constat suivant :

                    Problème : {finding.Title}
                    Gravité : {finding.Severity}
                    Emplacement : {finding.Location}
                    Recommandation initiale : {finding.Recommendation}

                    Fournis une recommandation structurée selon
                    les cinq sections demandées.
                    """
                }
            }
        });

        // Envoi de la requête vers Microsoft Foundry
        using var response = await Client.SendAsync(
            request,
            cancellationToken);

        response.EnsureSuccessStatusCode();

        // Lecture de la réponse du modèle
        using var json = JsonDocument.Parse(
            await response.Content.ReadAsStringAsync(
                cancellationToken));

        var recommendation = json.RootElement
            .GetProperty("choices")[0]
            .GetProperty("message")
            .GetProperty("content")
            .GetString();

        if (string.IsNullOrWhiteSpace(recommendation))
        {
            throw new InvalidOperationException(
                "Microsoft Foundry a renvoyé une réponse vide.");
        }

        return recommendation.Trim();
    }
}
