import {
  calculateSecurityScore,
  isDemoScore
} from './securityScore';

import { jsPDF } from 'jspdf';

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

export default function ExportPdf({
  report
}: {
  report: Report;
}) {
  function exportReport() {
    try {
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const width = 210;
      const height = 297;
      const margin = 15;
      const contentWidth = width - margin * 2;

      let y = 15;

      doc.setProperties({
        title: "Rapport d'audit de sécurité",
        author: 'Audit IA',
        subject: 'Audit de sécurité applicative',
        creator: 'Audit IA - EMSI'
      });

      function cleanText(text: string) {
        return text
          .replace(/[‘’]/g, "'")
          .replace(/[“”]/g, '"')
          .replace(/[–—]/g, '-')
          .replace(/`{1,3}/g, '')
          .replace(/\*\*/g, '');
      }

      function ensureSpace(space: number) {
        if (y + space > height - 20) {
          doc.addPage();
          y = margin;
        }
      }

      function paragraph(
        text: string,
        size = 11,
        bold = false,
        color: [number, number, number] = [30, 41, 59]
      ) {
        doc.setFont('helvetica', bold ? 'bold' : 'normal');
        doc.setFontSize(size);
        doc.setTextColor(...color);

        const lineHeight = size * 0.46;

        const lines: string[] = doc.splitTextToSize(
          cleanText(text),
          contentWidth
        );

        for (const line of lines) {
          ensureSpace(lineHeight);

          doc.text(line, margin, y);
          y += lineHeight;
        }

        y += 3;
      }

      // En-tête professionnel

      doc.setFillColor(20, 36, 58);

      doc.roundedRect(
        margin, y,
        contentWidth, 30,
        3, 3, 'F'
      );

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(25);
      doc.text('Audit IA', margin + 7, y + 13);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);

      doc.text(
        'Plateforme de sécurité applicative',
        margin + 7,
        y + 22
      );

      y += 42;

      paragraph(
        "Rapport d'audit de sécurité",
        19,
        true
      );

      paragraph(`Application : ${report.projectName}`);

      if (report.fileName) {
        paragraph(`Fichier analysé : ${report.fileName}`);
      }

      if (report.targetUrl) {
        paragraph(`${report.auditFailedAt ? 'URL demandée' : 'URL auditée'} : ${report.targetUrl}`);
      }

      paragraph(
        `Date d'export : ${new Date().toLocaleString('fr-FR')}`
      );

      if (report.summary?.includes('Microsoft Foundry')) {
        paragraph(
          'Recommandations : Microsoft Foundry - GPT-4.1 mini'
        );
      }

      if (report.summary) {
        paragraph(report.summary);
      }

      const securityScore = calculateSecurityScore(report);

      if (securityScore !== null) {
        paragraph(
        `Score indicatif de sécurité${isDemoScore(report)
  ? ' (simulé)'
  : ''} : ${securityScore}/100`,
          16,
          true
        );

        paragraph(
          "Indicateur interne basé sur les constats enregistrés. " +
          "Ne garantit pas l'absence de vulnérabilités.",
          10
        );

        paragraph(
          "Pénalités : critique 30, élevée 20, moyenne 10, faible 5.",
          9
        );
      }

      if (report.auditFailedAt) {
        paragraph(`Date de la tentative : ${new Date(report.auditFailedAt).toLocaleString('fr-FR')}`);
        paragraph('Page non analysée. Aucun score calculé.');
      } else {
        // Statistiques

        const total = report.findings.length;

        const high = report.findings.filter(f =>
          ['élevée', 'critique'].includes(
            f.severity.toLowerCase()
          )
        ).length;

        const medium = report.findings.filter(f =>
          f.severity.toLowerCase() === 'moyenne'
        ).length;

        const low = report.findings.filter(f =>
          f.severity.toLowerCase() === 'faible'
        ).length;

        const stats: {
          label: string;
          value: number;
          color: [number, number, number];
        }[] = [
          {
            label: 'Constats',
            value: total,
            color: [37, 99, 235]
          },
          {
            label: 'Élevés / critiques',
            value: high,
            color: [220, 38, 38]
          },
          {
            label: 'Moyens',
            value: medium,
            color: [217, 119, 6]
          },
          {
            label: 'Faibles',
            value: low,
            color: [5, 150, 105]
          }
        ];

        ensureSpace(35);

        const gap = 4;
        const cardWidth = (contentWidth - gap * 3) / 4;

        stats.forEach((stat, index) => {
          const x = margin + index * (cardWidth + gap);

          doc.setFillColor(241, 245, 249);
          doc.roundedRect(x, y, cardWidth, 27, 2, 2, 'F');

          doc.setTextColor(...stat.color);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(23);

          doc.text(
            String(stat.value),
            x + cardWidth / 2,
            y + 12,
            { align: 'center' }
          );

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(9);
          doc.setTextColor(30, 41, 59);

          doc.text(
            stat.label,
            x + cardWidth / 2,
            y + 21,
            { align: 'center' }
          );
        });

        y += 39;

        paragraph('Constats de sécurité', 17, true);

        if (total === 0) {
          paragraph('Aucun constat relevé par cet audit.');
        }

        // Détails des vulnérabilités

        report.findings.forEach((finding, index) => {
          ensureSpace(42);

          const severity = finding.severity.toLowerCase();

          let color: [number, number, number] = [100, 116, 139];

          if (
            severity === 'critique' ||
            severity === 'élevée'
          ) {
            color = [220, 38, 38];
          } else if (severity === 'moyenne') {
            color = [217, 119, 6];
          } else if (severity === 'faible') {
            color = [5, 150, 105];
          }

          doc.setDrawColor(...color);
          doc.setLineWidth(0.8);
          doc.line(margin, y, width - margin, y);

          y += 8;

          paragraph(
            `${index + 1}. ${finding.title}`,
            14,
            true
          );

          paragraph(
            `Gravité : ${finding.severity}`,
            11,
            true,
            color
          );

          paragraph(
            `Emplacement : ${finding.location}`
          );

          paragraph('Recommandations', 12, true);

          const sections = finding.recommendation.split(
            /(?=[1-5]\.\s*(?:DESCRIPTION|RISQUE|SOLUTION|EXEMPLE DE CORRECTION|V[ÉE]RIFICATION))/i
          );

          sections.forEach(section => {
            if (!section.trim()) return;

            const match = section.trim().match(
              /^([1-5]\.\s*(?:DESCRIPTION|RISQUE|SOLUTION|EXEMPLE DE CORRECTION|V[ÉE]RIFICATION))\s*:?\s*([\s\S]*)$/i
            );

            if (match) {
              ensureSpace(17);

              paragraph(
                match[1],
                11,
                true,
                [37, 99, 235]
              );

              paragraph(match[2], 10);
            } else {
              paragraph(section, 10);
            }
          });

          y += 8;
        });

      }

      // Pied de page et numérotation

      const pages = doc.getNumberOfPages();

      for (let page = 1; page <= pages; page++) {
        doc.setPage(page);

        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.3);

        doc.line(
          margin,
          height - 15,
          width - margin,
          height - 15
        );

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);

        doc.text(
          "Audit IA - Projet de fin d'année - EMSI",
          margin,
          height - 9
        );

        doc.text(
          `Page ${page} / ${pages}`,
          width - margin,
          height - 9,
          { align: 'right' }
        );
      }

      // Téléchargement direct du PDF

      const date = new Date().toISOString().slice(0, 10);

      doc.save(`Audit-IA-Rapport-${date}.pdf`);

    } catch (error) {
      console.error('Erreur export PDF', error);

      alert("Impossible de générer le PDF.");
    }
  }

  return (
    <button
      type="button"
      className="export-pdf-button"
      onClick={exportReport}
    >
      ↓ Exporter en PDF
    </button>
  );
}
