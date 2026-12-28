import {
  calculateSecurityScore,
  isDemoScore
} from './securityScore';

import { createRoot } from 'react-dom/client';
import { useState, type FormEvent } from 'react';
import AuditHistory from './AuditHistory';
import './styles.css';
import ExportPdf from './ExportPdf';
import SecurityGauge from './SecurityGauge';

type Finding = {
  title: string;
  severity: string;
  location: string;
  recommendation: string;
};

type Report = {
  projectName: string;
  targetUrl?: string;
  fileName?: string;
  summary?: string;
  auditFailedAt?: string;
  findings: Finding[];
};

function severityClass(severity: string) {
  const value = severity.toLowerCase();

  if (value === 'élevée' || value === 'critique') {
    return 'high';
  }

  if (value === 'moyenne') {
    return 'medium';
  }

  if (value === 'faible') {
    return 'low';
  }

  return 'unknown';
}

// Recommandations structurées de Microsoft Foundry

function Recommendation({ text }: { text: string }) {
  const sections = text.split(
    /(?:^|\s+)(?=[1-5]\.\s*(?:DESCRIPTION|RISQUE|SOLUTION|EXEMPLE DE CORRECTION|V[ÉE]RIFICATION)\b)/i
  ).filter(section => section.trim());

  return (
    <div className="recommendation">
      {sections.map((section, index) => {
        const match = section.match(
          /^([1-5]\.\s*(?:DESCRIPTION|RISQUE|SOLUTION|EXEMPLE DE CORRECTION|V[ÉE]RIFICATION))\s*:?\s*([\s\S]*)$/i
        );

        return (
          <div
            className="recommendation-section"
            key={index}
          >
            {match ? (
              <>
                <h4>{match[1]}</h4>
                <p>{match[2]}</p>
              </>
            ) : (
              <p>{section}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

// Cartes statistiques

function StatCard({
  label,
  value,
  color,
  symbol
}: {
  label: string;
  value: number | string;
  color: string;
  symbol: string;
}) {
  return (
    <div className={`stat-card ${color}`}>
      <div className="stat-icon">{symbol}</div>
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value}</strong>
    </div>
  );
}

function App() {

  // États du formulaire

  const [mode, setMode] = useState<
    'website' | 'configuration' | 'source'
  >('website');

  const [url, setUrl] = useState('');
  const [websiteName, setWebsiteName] = useState('');
  const [name, setName] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const [isDemo, setIsDemo] = useState(false);

  const [report, setReport] =
    useState<Report | null>(null);

  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const [filter, setFilter] = useState('all');

  // États de l'historique SQLite

  const [historyRefresh, setHistoryRefresh] = useState(0);

  const [isHistorical, setIsHistorical] = useState(false);

  // Calcul des statistiques

  const findings = report?.findings ?? [];

  const total = findings.length;

  const securityScore = report
    ? calculateSecurityScore(report)
    : null;

  const high = findings.filter(
    finding => severityClass(finding.severity) === 'high'
  ).length;

  const medium = findings.filter(
    finding => severityClass(finding.severity) === 'medium'
  ).length;

  const low = findings.filter(
    finding => severityClass(finding.severity) === 'low'
  ).length;

  const unknown = total - high - medium - low;

  const percentage = (value: number) =>
    total ? (value / total) * 100 : 0;

  // Graphique dynamique

  const distribution = total
    ? `conic-gradient(
        #dc2626 0% ${percentage(high)}%,
        #f59e0b ${percentage(high)}% ${percentage(high + medium)}%,
        #059669 ${percentage(high + medium)}% ${percentage(high + medium + low)}%,
        #94a3b8 ${percentage(high + medium + low)}% 100%
      )`
    : '#e2e8f0';

  const visibleFindings = findings.filter(
    finding =>
      filter === 'all' ||
      severityClass(finding.severity) === filter
  );

  const foundryUsed =
    report?.summary?.includes(
      'Recommandations générées via Microsoft Foundry.'
    ) ?? false;

  // Lancement d'un nouvel audit

  async function submit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const demo =
      (event.nativeEvent as SubmitEvent)
        .submitter?.id === 'website-demo';

    setError('');
    setReport(null);
    setFilter('all');
    setIsHistorical(false);

    if (mode === 'website' && !demo && !websiteName.trim()) {
      setError("Saisis le nom de l'application.");
      return;
    }

    if (mode !== 'website' && !name.trim()) {
      setError('Saisis un nom de projet.');
      return;
    }

    if (
      mode === 'configuration' &&
      file &&
      file.size > 64 * 1024
    ) {
      setError('Le fichier dépasse 64 Kio.');
      return;
    }

    if (mode === 'source') {
      if (!file) {
        setError('Sélectionne un fichier de code source.');
        return;
      }

      if (!/\.(cs|java|js|jsx|ts|tsx|py|php)$/i.test(file.name)) {
        setError('Type de fichier non autorisé.');
        return;
      }

      if (file.size > 256 * 1024) {
        setError('Le fichier dépasse 256 Kio.');
        return;
      }
    }

    setPending(true);

    try {
      const isWebsite = mode === 'website';

      const endpoint = demo
        ? '/api/audits/website/demo'
        : isWebsite
          ? '/api/audits/website'
          : mode === 'source'
            ? '/api/audits/source-code?' +
              new URLSearchParams({
                projectName: name.trim(),
                fileName: file!.name
              })
          : file
            ? '/api/audits/configuration?' +
              new URLSearchParams({
                projectName: name.trim()
              })
            : '/api/audits/demo';

      const response = await fetch(
        endpoint,
        demo
          ? undefined
          : {
              method: 'POST',

              headers: {
                'Content-Type': mode === 'source'
                  ? 'text/plain'
                  : 'application/json'
              },

              body: isWebsite
                ? JSON.stringify({
                    url: url.trim(),
                    projectName: websiteName.trim()
                  })
                : file ??
                  JSON.stringify({
                    projectName: name.trim()
                  })
            }
      );

      if (!response.ok) {
        const problem = await response
          .json()
          .catch(() => null);

        if (isWebsite && !demo && [422, 502, 504].includes(response.status)) {
          const target = new URL(url.trim());

          setReport({
            projectName: websiteName.trim(),
            targetUrl: target.origin + target.pathname,
            auditFailedAt: new Date().toISOString(),
            summary: 'Sécurité indéterminée. ' +
              (problem?.message ?? 'La page n’a pas pu être analysée.'),
            findings: []
          });
          setIsDemo(false);
          return;
        }

        setError(
          problem?.message ??
          'Impossible de générer le rapport.'
        );

        return;
      }

      const data = await response.json() as Report;

      setReport(data);

      setIsDemo(demo || (!isWebsite && !file));

      // Actualisation de l'historique
      setHistoryRefresh(previous => previous + 1);

    } catch {
      setError(
        'Connexion impossible. Vérifie que le backend .NET est démarré.'
      );
    } finally {
      setPending(false);
    }
  }

  // Ouverture d'un rapport enregistré dans SQLite

  async function openHistoryReport(id: number) {
    setPending(true);
    setError('');

    try {
      const response = await fetch(
        `/api/audits/history/${id}`
      );

      if (!response.ok) {
        throw new Error('Rapport indisponible');
      }

      const data = await response.json();

      setReport(data.report as Report);

      setMode(
        data.auditType === 'Code source (SAST)'
          ? 'source'
          : data.auditType === 'Site web' ||
            data.auditType === 'Démonstration web'
            ? 'website'
            : 'configuration'
      );

      setIsDemo(
        data.auditType.startsWith('Démonstration')
      );

      setIsHistorical(true);
      setFilter('all');

      window.location.hash = 'report';

    } catch {
      setError(
        "Impossible d'ouvrir le rapport enregistré."
      );

      window.location.hash = 'new-audit';

    } finally {
      setPending(false);
    }
  }

  return (
    <div className="app-shell">

      {/* Navigation latérale */}

      <aside className="sidebar">

        <div className="brand">
          <div className="brand-icon">A</div>

          <div>
            <strong>Audit IA</strong>
            <small>Sécurité applicative</small>
          </div>
        </div>

        <nav aria-label="Navigation principale">

          <span className="nav-label">
            ESPACE DE TRAVAIL
          </span>

          <a href="#dashboard" className="nav-link">
            <span aria-hidden="true">▦</span>
            Tableau de bord
          </a>

          <a href="#new-audit" className="nav-link">
            <span aria-hidden="true">⊕</span>
            Nouvel audit
          </a>

          <a href="#report" className="nav-link">
            <span aria-hidden="true">▤</span>
            Rapport d'audit
          </a>

          <a href="#history" className="nav-link">
            <span aria-hidden="true">◷</span>
            Historique des audits
          </a>

        </nav>

        <div className="sidebar-bottom">
          <div className="project-info">

            <div className="project-avatar">HA</div>

            <div>
              <strong>Projet PFA</strong>
              <small>EMSI</small>
            </div>

          </div>
        </div>

      </aside>

      {/* Espace principal */}

      <div className="workspace">

        <header className="topbar">

          <div>
            <span className="breadcrumb">
              Espace de travail / Sécurité
            </span>
          </div>

          <div className="foundry-badge">
            <span
              className={`status-dot ${
                foundryUsed ? 'connected' : ''
              }`}
            />

            GPT-4.1 mini
          </div>

        </header>

        <main id="dashboard">

          {/* Titre */}

          <div className="page-heading">
            <div>
              <h1>Tableau de bord</h1>

              <p>
                Analyse de sécurité applicative assistée
                par intelligence artificielle.
              </p>
            </div>

            <a
              href="#new-audit"
              className="primary-link"
            >
              + Nouvel audit
            </a>
          </div>

          {/* Statistiques */}

          <div className="stats-grid">

            <StatCard
              label="Constats détectés"
              value={report ? total : '—'}
              color="blue"
              symbol="Σ"
            />

            <StatCard
              label="Gravité élevée ou critique"
              value={report ? high : '—'}
              color="high"
              symbol="!"
            />

            <StatCard
              label="Gravité moyenne"
              value={report ? medium : '—'}
              color="medium"
              symbol="!"
            />

            <StatCard
              label="Gravité faible"
              value={report ? low : '—'}
              color="low"
              symbol="✓"
            />

          </div>

          

         {securityScore !== null && report && (
  <SecurityGauge
    score={securityScore}
    projectName={report.projectName}
    findings={report.findings}
    simulated={isDemoScore(report)}
  />
)}

          <div className="overview-grid">

            <section className="panel">

              <h2>Répartition des constats</h2>

              <p className="muted">
                {isHistorical
                  ? 'Rapport sélectionné'
                  : 'Dernier rapport généré'}
              </p>

              <div className="chart-layout">

                <div
                  className="donut"
                  style={{ background: distribution }}
                  role="img"
                  aria-label={
                    report
                      ? `${total} constats : ${high} élevés ou critiques, ${medium} moyens, ${low} faibles, ${unknown} autres`
                      : 'Aucun audit effectué'
                  }
                >
                  <div className="donut-center">
                    <strong>
                      {report ? total : '—'}
                    </strong>

                    <span>Constats</span>
                  </div>
                </div>

                <div className="chart-legend">

                  <div>
                    <span className="legend-dot high" />
                    <span>Élevée / critique</span>
                    <strong>{high}</strong>
                  </div>

                  <div>
                    <span className="legend-dot medium" />
                    <span>Moyenne</span>
                    <strong>{medium}</strong>
                  </div>

                  <div>
                    <span className="legend-dot low" />
                    <span>Faible</span>
                    <strong>{low}</strong>
                  </div>

                  {unknown > 0 && (
                    <div>
                      <span className="legend-dot unknown" />
                      <span>Autre</span>
                      <strong>{unknown}</strong>
                    </div>
                  )}

                </div>

              </div>

            </section>

            {/* Dernier audit ou rapport historique */}

            <section className="panel">

              <h2>
                {isHistorical
                  ? 'Rapport sélectionné'
                  : 'Dernier audit'}
              </h2>

              {report ? (
                <div className="audit-status">

                  <span className="success-label">
                    {isHistorical
                      ? 'Rapport enregistré'
                      : 'Rapport généré'}
                  </span>

                  <h3>{report.projectName}</h3>

                  <p className="muted">
                    {isDemo
                      ? 'Audit de démonstration'
                      : mode === 'website'
                        ? 'Audit de site web'
                        : report.fileName
                          ? 'Audit du code source (SAST)'
                          : 'Audit de configuration'}
                  </p>

                  {report.summary && (
                    <p>{report.summary}</p>
                  )}

                  <a
                    className="text-link"
                    href="#report"
                  >
                    Consulter le rapport →
                  </a>

                </div>
              ) : (
                <div className="empty-state">

                  <span className="empty-icon">▤</span>

                  <h3>Aucun rapport disponible</h3>

                  <p>
                    Lance un audit ou consulte un rapport
                    dans l'historique.
                  </p>

                </div>
              )}

            </section>

          </div>

          {/* Formulaire d'audit */}

          <section
            id="new-audit"
            className="panel"
          >

            <div className="section-heading">
              <div>

                <h2>Nouvel audit de sécurité</h2>

                <p className="muted">
                  Analyse un site autorisé, une
                  configuration JSON ou du code source.
                </p>

              </div>
            </div>

            <form onSubmit={submit}>

              <label htmlFor="audit-mode">
                Type d'audit
              </label>

              <select
                id="audit-mode"
                value={mode}
                disabled={pending}
                onChange={event => {

                  setMode(
                    event.target.value === 'website'
                      ? 'website'
                      : event.target.value === 'source'
                        ? 'source'
                        : 'configuration'
                  );

                  setFile(null);

                  setReport(null);
                  setError('');
                  setFilter('all');
                  setIsHistorical(false);

                }}
              >

                <option value="website">
                  Site web
                </option>

                <option value="configuration">
                  Configuration JSON
                </option>

                <option value="source">
                  Code source (SAST)
                </option>

              </select>

              {mode === 'website' ? (
                <>

                  <label htmlFor="website-name">
                    Nom de l'application
                  </label>

                  <input
                    id="website-name"
                    value={websiteName}
                    required
                    maxLength={100}
                    disabled={pending}
                    placeholder="Ex. Layali Lounge"
                    onChange={event =>
                      setWebsiteName(event.target.value)
                    }
                  />

                  <label htmlFor="website-url">
                    URL du site autorisé
                  </label>

                  <input
                    id="website-url"
                    type="url"
                    value={url}
                    required
                    maxLength={2048}
                    disabled={pending}
                    placeholder="https://exemple.com"
                    onChange={event =>
                      setUrl(event.target.value)
                    }
                  />

                </>
              ) : (
                <>

                  <label htmlFor="project-name">
                    Nom du projet
                  </label>

                  <input
                    id="project-name"
                    value={name}
                    required
                    maxLength={100}
                    disabled={pending}
                    placeholder="Ex. CharityConnect"
                    onChange={event =>
                      setName(event.target.value)
                    }
                  />

                  <label htmlFor="configuration">
                    {mode === 'source'
                      ? 'Fichier de code source (256 Kio maximum)'
                      : 'Fichier JSON (64 Kio maximum)'}
                  </label>

                  <input
                    id="configuration"
                    type="file"
                    key={mode}
                    required={mode === 'source'}
                    accept={
                      mode === 'source'
                        ? '.cs,.java,.js,.jsx,.ts,.tsx,.py,.php'
                        : '.json,application/json'
                    }
                    disabled={pending}
                    onChange={event =>
                      setFile(
                        event.target.files?.[0] ?? null
                      )
                    }
                  />

                  <small>
                    {mode === 'source'
                      ? 'Formats autorisés : C#, Java, JavaScript, TypeScript, Python et PHP.'
                      : 'Sans fichier, un rapport fictif sera généré.'}
                  </small>

                </>
              )}

              <div className="form-actions">

                <button
                  type="submit"
                  disabled={pending}
                >

                  {pending
                    ? 'Traitement en cours…'
                    : 'Lancer l’audit'}

                </button>


              </div>

            </form>

            {pending && (
              <div
                className="loading-message"
                role="status"
              >
                <span className="spinner" />

                Traitement de la demande en cours…
              </div>
            )}

            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}

          </section>

          {/* Rapport détaillé */}

          <section
            id="report"
            className="panel"
            aria-live="polite"
            aria-busy={pending}
          >

            <div className="section-heading">

              <div>

                <h2>Rapport de sécurité</h2>
                {report && <ExportPdf report={report} />}

                {report && (
                  <p className="muted">
                    {report.projectName}
                  </p>
                )}

                {report?.fileName && (
                  <p className="muted">
                    Fichier analysé : {report.fileName}
                  </p>
                )}

                {report?.targetUrl && (
                  <p className="muted">
                    {report.targetUrl}
                  </p>
                )}

              </div>

              {report && (
                <select
                  className="filter-select"
                  aria-label="Filtrer par gravité"
                  value={filter}
                  onChange={event =>
                    setFilter(event.target.value)
                  }
                >

                  <option value="all">
                    Toutes les gravités
                  </option>

                  <option value="high">
                    Élevée / critique
                  </option>

                  <option value="medium">
                    Moyenne
                  </option>

                  <option value="low">
                    Faible
                  </option>

                  <option value="unknown">
                    Autre
                  </option>

                </select>
              )}

            </div>

            {!report ? (
              <div className="empty-state">

                <span className="empty-icon">▤</span>

                <h3>Aucun rapport disponible</h3>

                <p>
                  Les résultats de ton audit
                  apparaîtront ici.
                </p>

              </div>
            ) : (
              <>

                {isDemo && (
                  <p className="demo-notice">
                    Rapport de démonstration
                  </p>
                )}

                {isHistorical && (
                  <p className="demo-notice">
                    Rapport consulté depuis l'historique
                    SQLite.
                  </p>
                )}

                {report.summary && (
                  <div className="report-summary">
                    {report.summary}
                  </div>
                )}

                {visibleFindings.length === 0 && (
                  <div className="empty-state">
                    <p>
                      {report.auditFailedAt
                        ? 'Page non analysée. Aucun score calculé.'
                        : total === 0
                        ? 'Aucun constat relevé par cet audit.'
                        : 'Aucun constat pour cette gravité.'}
                    </p>
                  </div>
                )}

                {visibleFindings.map((finding, index) => (
                  <details
                    key={`${finding.title}-${finding.location}-${index}`}
                    className={`finding-card ${severityClass(
                      finding.severity
                    )}`}
                  >

                    <summary>

                      <div className="finding-title">

                        <span className="finding-dot" />

                        <div>
                          <h3>{finding.title}</h3>
                          <small>{finding.location}</small>
                        </div>

                      </div>

                      <span
                        className={`severity ${severityClass(
                          finding.severity
                        )}`}
                      >
                        {finding.severity}
                      </span>

                      <span className="chevron">⌄</span>

                    </summary>

                    <div className="finding-content">

                      <h4>Recommandation</h4>

                      <Recommendation
                        text={finding.recommendation}
                      />

                    </div>

                  </details>
                ))}

              </>
            )}

          </section>

          {/* Historique SQLite */}

          <AuditHistory
            refreshKey={historyRefresh}
            pending={pending}
            onOpen={openHistoryReport}
          />

          <footer>
            Audit IA · Projet de fin d'année · EMSI
          </footer>

        </main>

      </div>

    </div>
  );
}

createRoot(
  document.getElementById('root')!
).render(<App />);
