import { createRoot } from 'react-dom/client';
import { useState, type FormEvent } from 'react';
import './styles.css';

type Report = {
  projectName: string;
  findings: {
    title: string;
    severity: string;
    location: string;
    recommendation: string;
  }[];
};

function App() {
  const [name, setName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [isDemo, setIsDemo] = useState(true);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setReport(null);

    if (!name.trim()) {
      setError('Saisis un nom de projet.');
      return;
    }

    if (file && file.size > 64 * 1024) {
      setError('Le fichier dépasse 64 Kio.');
      return;
    }

    setPending(true);
    try {
      const endpoint = file
        ? '/api/audits/configuration?' + new URLSearchParams({ projectName: name.trim() })
        : '/api/audits/demo';
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: file ?? JSON.stringify({ projectName: name.trim() }),
      });

      if (!response.ok) {
        const problem = await response.json().catch(() => null);
        setError(problem?.message ?? 'Impossible de générer le rapport. Vérifie que l’API .NET est lancée.');
        return;
      }

      setReport(await response.json() as Report);
      setIsDemo(!file);
    } catch {
      setError('Impossible de générer le rapport. Vérifie que l’API .NET est lancée.');
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <header className="topbar"><div>Audit applicatif</div></header>
      <main>
        <section aria-labelledby="form-title">
          <h1 id="form-title">Auditer une configuration</h1>
          <p className="muted">Ajoute un fichier JSON pour vérifier sa configuration. Laisse le champ de fichier vide pour afficher un rapport fictif.</p>
          <form onSubmit={submit}>
            <label htmlFor="project-name">Nom du projet</label>
            <input id="project-name" value={name} maxLength={100} required
              disabled={pending} onChange={(event) => setName(event.target.value)}
              placeholder="Ex. Portail étudiant" />
            <label htmlFor="configuration">Fichier de configuration JSON (facultatif, 64 Kio maximum)</label>
            <input id="configuration" type="file" accept=".json,application/json"
              disabled={pending} onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
            <button type="submit" disabled={pending}>{pending ? 'Génération…' : 'Générer le rapport'}</button>
          </form>
          {error && <p className="error" role="alert">{error}</p>}
        </section>
        <div aria-live="polite" aria-busy={pending}>
          {report && <section aria-labelledby="report-title">
            <h2 id="report-title">{isDemo ? 'Rapport fictif' : 'Rapport de configuration'} · {report.projectName}</h2>
            {!report.findings.length && <p>Aucune valeur sensible potentielle relevée par cette vérification.</p>}
            {report.findings.map((finding) => (
              <article key={finding.title}>
                <div className="finding-header">
                  <h3>{finding.title}</h3>
                  <span className="severity">Gravité {finding.severity.toLowerCase()}</span>
                </div>
                <dl>
                  <dt>Emplacement</dt>
                  <dd><code>{finding.location}</code></dd>
                  <dt>Recommandation</dt>
                  <dd>{finding.recommendation}</dd>
                </dl>
              </article>
            ))}
          </section>}
        </div>
      </main>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
