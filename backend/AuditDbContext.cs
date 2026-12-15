
using Microsoft.EntityFrameworkCore;

class AuditDbContext : DbContext
{
    public AuditDbContext(
        DbContextOptions<AuditDbContext> options)
        : base(options)
    {
    }

    public DbSet<AuditHistory> Audits => Set<AuditHistory>();
}

class AuditHistory
{
    public int Id { get; set; }

    public string ProjectName { get; set; } = "";

    public string AuditType { get; set; } = "";

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public int FindingsCount { get; set; }

    public string ReportJson { get; set; } = "";
}
