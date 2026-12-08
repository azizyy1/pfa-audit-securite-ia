var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

app.MapGet("/api/health", () => Results.Ok(new { status = "ok" }));

app.MapPost("/api/audits/demo", (DemoAuditRequest request) =>
{
    var projectName = request.ProjectName?.Trim();

    if (string.IsNullOrEmpty(projectName) || projectName.Length > 100)
    {
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["projectName"] = ["Le nom du projet doit contenir entre 1 et 100 caractères."]
        });
    }

    return Results.Ok(new DemoReport(projectName,
    [
        new AuditFinding(
            "Secret fictif dans la configuration",
            "Élevée",
            "appsettings.example.json",
            "Déplacer la valeur sensible vers une variable d’environnement ou un gestionnaire de secrets.")
    ]));
});

app.MapPost("/api/audits/configuration", ConfigurationAudit.Analyze);

app.MapPost("/api/audits/website", WebsiteAudit.Analyze);
app.MapGet("/api/audits/website/demo", WebsiteAudit.Demo);

app.Run();

record DemoAuditRequest(string? ProjectName);
record DemoReport(string ProjectName, AuditFinding[] Findings);
record AuditFinding(string Title, string Severity, string Location, string Recommendation);
