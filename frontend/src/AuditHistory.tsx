
import { useEffect, useState } from 'react';

type HistoryItem = {
  id: number;
  projectName: string;
  auditType: string;
  createdAt: string;
  findingsCount: number;
};

type Props = {
  refreshKey: number;
  pending: boolean;
  onOpen: (id: number) => void;
};

export default function AuditHistory({
  refreshKey,
  pending,
  onOpen
}: Props) {
  const [audits, setAudits] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    async function loadHistory() {
      setLoading(true);
      setError('');

      try {
        const response = await fetch(
          '/api/audits/history',
          { signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error('Historique indisponible');
        }

        const data = await response.json();
        setAudits(data as HistoryItem[]);

      } catch {
        if (!controller.signal.aborted) {
          setError(
            "Impossible de charger l'historique."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadHistory();

    return () => controller.abort();
  }, [refreshKey]);

  return (
    <section id="history" className="panel">

      <div className="section-heading">
        <div>
          <h2>Historique des audits</h2>
          <p className="muted">
            Consulte les 50 derniers rapports enregistrés.
          </p>
        </div>

        <span className="history-count">
          {audits.length} audit(s)
        </span>
      </div>

      {loading ? (
        <p className="muted">Chargement...</p>
      ) : error ? (
        <p className="error">{error}</p>
      ) : audits.length === 0 ? (
        <div className="empty-state">
          Aucun audit enregistré.
        </div>
      ) : (
        <div className="history-table-wrapper">
          <table className="history-table">
            <thead>
              <tr>
                <th>Application</th>
                <th>Type</th>
                <th>Date</th>
                <th>Constats</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              {audits.map(audit => (
                <tr key={audit.id}>
                  <td>{audit.projectName}</td>
                  <td>{audit.auditType}</td>
                  <td>
                    {new Date(
                      /(?:Z|[+-]\d{2}:\d{2})$/.test(audit.createdAt)
                        ? audit.createdAt
                        : audit.createdAt + 'Z'
                    ).toLocaleString('fr-FR')}
                  </td>
                  <td>
                    <span className="history-count">
                      {audit.findingsCount}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => onOpen(audit.id)}
                    >
                      Consulter
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>

          </table>
        </div>
      )}

    </section>
  );
}
