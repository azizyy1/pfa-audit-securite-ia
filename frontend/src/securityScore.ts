type ScoreReport = {
  targetUrl?: string;
  summary?: string;
  findings: { severity: string }[];
};

export function isDemoScore(report: ScoreReport): boolean {
  return /^Réponse HTTP simulée\./i.test(
    report.summary ?? ''
  );
}

export function calculateSecurityScore(
  report: ScoreReport
): number | null {

  const isDemo = isDemoScore(report);

  const isSuccessfulWebAudit =
    !!report.targetUrl &&
    /Réponse HTTP 2[0-9]{2}\b/i.test(
      report.summary ?? ''
    );

  if (!isDemo && !isSuccessfulWebAudit) {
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