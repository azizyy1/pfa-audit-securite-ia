
using Microsoft.Data.Sqlite;

static class SqliteBackupService
{
    private static readonly object SyncLock = new();

    public static void Restore(
        string databasePath,
        string? backupPath)
    {
        if (string.IsNullOrWhiteSpace(backupPath))
            return;

        if (!File.Exists(databasePath) &&
            File.Exists(backupPath))
        {
            File.Copy(backupPath, databasePath);
        }
    }

    public static void Backup(
        string databasePath,
        string? backupPath)
    {
        if (string.IsNullOrWhiteSpace(backupPath))
            return;

        lock (SyncLock)
        {
            Directory.CreateDirectory(
                Path.GetDirectoryName(
                    Path.GetFullPath(backupPath))!);

            var tempPath = Path.Combine(
                Path.GetTempPath(),
                $"audit-{Guid.NewGuid():N}.db");

            var pendingPath =
                backupPath + ".pending";

            try
            {
                using (var source = new SqliteConnection(
                    new SqliteConnectionStringBuilder
                    {
                        DataSource = databasePath,
                        Pooling = false
                    }.ToString()))
                using (var destination = new SqliteConnection(
                    new SqliteConnectionStringBuilder
                    {
                        DataSource = tempPath,
                        Pooling = false
                    }.ToString()))
                {
                    source.Open();
                    destination.Open();

                    source.BackupDatabase(destination);

                    using var command =
                        destination.CreateCommand();

                    command.CommandText =
                        "PRAGMA journal_mode=DELETE;";

                    command.ExecuteScalar();
                }

                File.Copy(tempPath, pendingPath, true);
                File.Move(pendingPath, backupPath, true);
            }
            finally
            {
                File.Delete(tempPath);
            }
        }
    }
}
