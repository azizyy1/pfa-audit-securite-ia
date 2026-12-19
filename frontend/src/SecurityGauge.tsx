
type Props = {
  score: number;
  projectName: string;
  findings: { severity: string }[];
  simulated?: boolean;
};

export default function SecurityGauge({
  score,
  projectName,
  findings,
  simulated = false
}: Props) {

  const color =
    score >= 80 ? '#059669'
    : score >= 60 ? '#d97706'
    : '#dc2626';

  const status =
    score >= 80
      ? 'Bon sur le périmètre testé'
      : score >= 60
        ? 'Sécurité à améliorer'
        : 'Corrections prioritaires';

  const levels = [
    {
      name: 'Critiques',
      severity: 'critique',
      color: '#dc2626'
    },
    {
      name: 'Élevées',
      severity: 'élevée',
      color: '#dc2626'
    },
    {
      name: 'Moyennes',
      severity: 'moyenne',
      color: '#b45309'
    },
    {
      name: 'Faibles',
      severity: 'faible',
      color: '#059669'
    }
  ];

  return (
    <section className="panel gauge-card">

      <h2>Score indicatif de sécurité</h2>

{simulated && (
  <p className="muted">
    Score simulé — Audit de démonstration
  </p>
)}

      <p className="muted">{projectName}</p>

      <div className="gauge-visual">

        <svg
          viewBox="0 0 240 150"
          role="img"
          aria-label={`Score de sécurité : ${score} sur 100`}
        >

          <path
            d="M25 125 A95 95 0 0 1 215 125"
            stroke="#e2e8f0"
            strokeWidth="17"
            fill="none"
            strokeLinecap="round"
          />

          <path
            d="M25 125 A95 95 0 0 1 215 125"
            stroke={color}
            strokeWidth="17"
            fill="none"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray={`${score} 100`}
            opacity={score === 0 ? 0 : 1}
            className="gauge-progress"
          />

          <text
            x="120"
            y="108"
            fontSize="48"
            fontWeight="bold"
            textAnchor="middle"
            fill={color}
          >
            {score}
          </text>

          <text
            x="120"
            y="132"
            fontSize="15"
            textAnchor="middle"
            fill="#64748b"
          >
            sur 100
          </text>

        </svg>

        <span
          className="gauge-badge"
          style={{
            color,
            backgroundColor: `${color}15`
          }}
        >
          {status}
        </span>

      </div>

      <div className="gauge-divider" />

      {levels.map(level => {

        const count = findings.filter(finding =>
          finding.severity.trim().toLowerCase()
            === level.severity
        ).length;

        return (
          <div
            className="gauge-result-row"
            key={level.severity}
          >

            <span style={{ color: level.color }}>
              {level.name}
            </span>

            <strong>{count}</strong>

          </div>
        );
      })}

      <div className="gauge-result-total">
        <strong>Total des constats</strong>
        <strong>{findings.length}</strong>
      </div>

      <p className="gauge-description">
        Score calculé automatiquement à partir des
        constats enregistrés. Cet indicateur interne
        ne garantit pas l'absence de vulnérabilités.
      </p>

    </section>
  );
}
