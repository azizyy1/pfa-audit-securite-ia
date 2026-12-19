
type ScoreReport = {
  targetUrl?: string;
  summary?: string;
  findings: { severity: string }[];
};

export function calculateSecurityScore(
  report: ScoreReport
): number | null {

  // Réservé aux audits web réussis.
  if (
    !report.targetUrl ||
    !/Réponse HTTP 2[0-9]{2}\b/i.test(report.summary ?? '')
  ) {
    return null;
  }

  const weights: Record<string, number> = {
    critique: 30,
    élevée: 20,
    moyenne: 10,
    faible: 5
  };

  let penalty = 0;

  for (const finding of report.findings) {
    const severity = finding.severity
      .trim()
      .toLowerCase();

    const weight = weights[severity];

    if (weight === undefined) {
      return null;
    }

    penalty += weight;
  }

  return Math.max(0, 100 - penalty);
}
