
using System.Text.Json;
using Microsoft.EntityFrameworkCore;

static class AuditHistoryService
{
    private static readonly JsonSerializerOptions JsonOptions =
        new(JsonSerializerDefaults.Web);

    public static async ValueTask<object?> SaveResultAsync(
        EndpointFilterInvocationContext context,
        EndpointFilterDelegate next)
    {
        var result = await next(context);

        if (result is not IValueHttpResult valueResult)
        {
            return result;
        }

        var report = valueResult.Value;

        var history = report switch
        {
            SourceCodeReport source => new AuditHistory
            {
                ProjectName = source.ProjectName,
                FindingsCount = source.Findings.Length,
                AuditType = "Code source (SAST)"
            },

            WebsiteReport website => new AuditHistory
            {
                ProjectName = website.ProjectName,
                FindingsCount = website.Findings.Length,
                AuditType = context.HttpContext.Request.Path
                    .Value?.EndsWith("/demo") == true
                    ? "Démonstration web"
                    : "Site web"
            },

            DemoReport configuration => new AuditHistory
            {
                ProjectName = configuration.ProjectName,
                FindingsCount = configuration.Findings.Length,
                AuditType = context.HttpContext.Request.Path
                    .Value?.EndsWith("/demo") == true
                    ? "Démonstration JSON"
                    : "Configuration JSON"
            },

            _ => null
        };

        if (history is null || report is null)
        {
            return result;
        }

        history.ReportJson = JsonSerializer.Serialize(
            report,
            report.GetType(),
            JsonOptions);

        var db = context.HttpContext.RequestServices
            .GetRequiredService<AuditDbContext>();

        db.Audits.Add(history);

        await db.SaveChangesAsync(
    context.HttpContext.RequestAborted);

        var appConfig = context.HttpContext
    .RequestServices
    .GetRequiredService<IConfiguration>();

        SqliteBackupService.Backup(
            db.Database.GetDbConnection().DataSource,
            appConfig["Database:BackupPath"]);

        return result;
    }

    public static async Task<IResult> GetAll(
        AuditDbContext db,
        CancellationToken cancellationToken)
    {
        var audits = await db.Audits
            .AsNoTracking()
            .OrderByDescending(audit => audit.CreatedAt)
            .ThenByDescending(audit => audit.Id)
            .Take(50)
            .ToListAsync(cancellationToken);

        return Results.Ok(audits.Select(audit => new
        {
            audit.Id,
            audit.ProjectName,
            audit.AuditType,
            audit.CreatedAt,
            audit.FindingsCount
        }));
    }

    public static async Task<IResult> GetById(
        int id,
        AuditDbContext db,
        CancellationToken cancellationToken)
    {
        var audit = await db.Audits
            .AsNoTracking()
            .FirstOrDefaultAsync(
                item => item.Id == id,
                cancellationToken);

        if (audit is null)
        {
            return Results.NotFound();
        }

        return Results.Ok(new
        {
            audit.Id,
            audit.ProjectName,
            audit.AuditType,
            audit.CreatedAt,
            audit.FindingsCount,
            Report = JsonSerializer.Deserialize<JsonElement>(
                audit.ReportJson)
        });
    }
}
