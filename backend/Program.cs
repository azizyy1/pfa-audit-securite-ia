
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

// Configuration SQLite
var databasePath =
    builder.Configuration["Database:Path"]
    ?? Path.Combine(
        builder.Environment.ContentRootPath,
        "audit.db");

var databaseDirectory = Path.GetDirectoryName(
    Path.GetFullPath(databasePath));

Directory.CreateDirectory(databaseDirectory!);
var backupPath =
    builder.Configuration["Database:BackupPath"];

SqliteBackupService.Restore(
    databasePath,
    backupPath);

builder.Services.AddDbContext<AuditDbContext>(options =>
    options.UseSqlite($"Data Source={databasePath}"));

var app = builder.Build();
app.UseDefaultFiles();
app.UseStaticFiles();

// Création de la base de données au démarrage
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider
        .GetRequiredService<AuditDbContext>();

    await db.Database.EnsureCreatedAsync();
}

// Vérification de l'API
app.MapGet("/api/health", () =>
    Results.Ok(new { status = "ok" }));

// Routes d'audit avec sauvegarde automatique
var audits = app.MapGroup("/api/audits");

audits.AddEndpointFilter(
    AuditHistoryService.SaveResultAsync);

// Démonstration JSON
audits.MapPost("/demo", (DemoAuditRequest request) =>
{
    var projectName = request.ProjectName?.Trim();

    if (string.IsNullOrEmpty(projectName) ||
        projectName.Length > 100)
    {
        return Results.ValidationProblem(
            new Dictionary<string, string[]>
            {
                ["projectName"] =
                [
                    "Le nom du projet doit contenir entre 1 et 100 caractères."
                ]
            });
    }

    return Results.Ok(new DemoReport(
        projectName,
        [
            new AuditFinding(
                "Secret fictif dans la configuration",
                "Élevée",
                "appsettings.example.json",
                "Déplacer la valeur sensible vers un gestionnaire de secrets."
            )
        ]));
});

// Audit de configuration
audits.MapPost(
    "/configuration",
    ConfigurationAudit.Analyze);

// Audit statique du code source (SAST)
audits.MapPost(
    "/source-code",
    SourceCodeAudit.Analyze);

// Audit web
audits.MapPost(
    "/website",
    WebsiteAudit.Analyze);

// Démonstration web
audits.MapGet(
    "/website/demo",
    WebsiteAudit.Demo);

// Historique des audits
app.MapGet(
    "/api/audits/history",
    AuditHistoryService.GetAll);

app.MapGet(
    "/api/audits/history/{id:int}",
    AuditHistoryService.GetById);

app.Run();

// Modèles
record DemoAuditRequest(string? ProjectName);

record DemoReport(
    string ProjectName,
    AuditFinding[] Findings);

record AuditFinding(
    string Title,
    string Severity,
    string Location,
    string Recommendation);
