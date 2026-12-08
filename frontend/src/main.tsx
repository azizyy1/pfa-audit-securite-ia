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

    setPending(true);
    try {
      const response = await fetch('/api/audits/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectName: name.trim() }),
      });

      if (!response.ok) {
        throw new Error('Le serveur n’a pas pu générer le rapport de démonstration.');
      }

      setReport(await response.json() as Report);
    } catch (failure) {
      setError(failure instanceof TypeError
        ? 'Connexion à l’API impossible. Vérifie que le serveur .NET est lancé.'
        : 'Impossible de générer le rapport de démonstration. Réessaie.');
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <header className="topbar"><div>Audit applicatif</div></header>
      <main>
        <section aria-labelledby="form-title">
          <h1 id="form-title">Générer un rapport de démonstration</h1>
          <p className="muted">Saisis un nom de projet pour afficher un exemple de rapport. Les constats sont fictifs.</p>
          <form onSubmit={submit}>
            <label htmlFor="project-name">Nom du projet</label>
            <input id="project-name" value={name} maxLength={100} required
              disabled={pending} onChange={(event) => setName(event.target.value)}
              placeholder="Ex. Portail étudiant" />
            <button type="submit" disabled={pending}>{pending ? 'Génération…' : 'Générer le rapport'}</button>
          </form>
          {error && <p className="error" role="alert">{error}</p>}
        </section>
        <div aria-live="polite" aria-busy={pending}>
          {report && <section aria-labelledby="report-title">
            <h2 id="report-title">Rapport fictif · {report.projectName}</h2>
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
