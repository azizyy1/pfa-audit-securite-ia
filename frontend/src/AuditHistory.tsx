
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

function parseDate(value: string) {
  return new Date(
    /(?:Z|[+-]\d{2}:\d{2})$/.test(value)
      ? value
      : value + 'Z'
  );
}

export default function AuditHistory({
  refreshKey,
  pending,
  onOpen
}: Props) {
  const [audits, setAudits] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortBy, setSortBy] = useState('recent');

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

        if (!controller.signal.aborted) {
          setAudits(data as HistoryItem[]);
        }
      } catch {
        if (!controller.signal.aborted) {
          setError("Impossible de charger l'historique.");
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

  const auditTypes = Array.from(
    new Set(audits.map(audit => audit.auditType))
  );

  const filteredAudits = audits
    .filter(audit => {
      const matchesSearch = audit.projectName
        .toLowerCase()
        .includes(search.trim().toLowerCase());

      const matchesType =
        typeFilter === 'all' ||
        audit.auditType === typeFilter;

      return matchesSearch && matchesType;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'old':
          return (
            parseDate(a.createdAt).getTime() -
            parseDate(b.createdAt).getTime()
          );

        case 'most':
          return b.findingsCount - a.findingsCount;

        case 'least':
          return a.findingsCount - b.findingsCount;

        case 'name':
          return a.projectName.localeCompare(
            b.projectName,
            'fr'
          );

        default:
          return (
            parseDate(b.createdAt).getTime() -
            parseDate(a.createdAt).getTime()
          );
      }
    });

  function resetFilters() {
    setSearch('');
    setTypeFilter('all');
    setSortBy('recent');
  }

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

      <div className="history-filters">

        <div className="history-search">
          <label htmlFor="history-search">
            Rechercher une application
          </label>

          <input
            id="history-search"
            type="search"
            placeholder="Nom du projet ou URL..."
            value={search}
            onChange={event =>
              setSearch(event.target.value)
            }
          />
        </div>

        <div className="history-filter">
          <label htmlFor="history-type">
            Type d'audit
          </label>

          <select
            id="history-type"
            value={typeFilter}
            onChange={event =>
              setTypeFilter(event.target.value)
            }
          >
            <option value="all">
              Tous les types
            </option>

            {auditTypes.map(type => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        <div className="history-filter">
          <label htmlFor="history-sort">
            Trier par
          </label>

          <select
            id="history-sort"
            value={sortBy}
            onChange={event =>
              setSortBy(event.target.value)
            }
          >
            <option value="recent">
              Plus récents
            </option>

            <option value="old">
              Plus anciens
            </option>

            <option value="most">
              Plus de constats
            </option>

            <option value="least">
              Moins de constats
            </option>

            <option value="name">
              Nom de l'application
            </option>
          </select>
        </div>

      </div>

      <div className="history-results">

        <span className="muted" aria-live="polite">
          {filteredAudits.length} résultat(s) sur {audits.length}
        </span>

        <button
          type="button"
          className="history-reset"
          onClick={resetFilters}
        >
          Réinitialiser
        </button>

      </div>

      {loading ? (
        <p className="muted">
          Chargement...
        </p>
      ) : error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : audits.length === 0 ? (
        <div className="empty-state">
          <h3>Aucun audit enregistré</h3>
          <p>Lance ton premier audit de sécurité.</p>
        </div>
      ) : filteredAudits.length === 0 ? (
        <div className="empty-state">
          <h3>Aucun résultat trouvé</h3>
          <p>
            Modifie les critères de recherche.
          </p>

          <button
            type="button"
            className="history-reset"
            onClick={resetFilters}
          >
            Effacer les filtres
          </button>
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
              {filteredAudits.map(audit => (
                <tr key={audit.id}>

                  <td className="history-project-name">
                    {audit.projectName}
                  </td>

                  <td>
                    <span className="history-type-badge">
                      {audit.auditType}
                    </span>
                  </td>

                  <td>
                    {parseDate(
                      audit.createdAt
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
