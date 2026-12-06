import type { AnalysisResult, LedgerEntry } from '../lib/types';

function escapeCsv(val: string | number): string {
  const s = String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportAnalysisToCsv(analysis: AnalysisResult): void {
  const headers = [
    'Coin ID',
    'Denomination',
    'Code',
    'Unit Value',
    'Radius (px)',
    'Diameter (px)',
    'Estimated Diameter (mm)',
    'Spec Diameter (mm)',
    'Area (px^2)',
    'Circularity',
    'Aspect Ratio',
    'Metallic Finish',
    'RGB',
    'HSV',
    'Confidence',
  ];

  const rows = analysis.coins.map((c) => [
    c.id,
    c.label,
    c.code,
    c.unitValue,
    c.radiusPx,
    c.diameterPx,
    c.estimatedDiameterMm,
    c.specDiameterMm,
    c.areaPx,
    c.circularity,
    c.aspectRatio,
    c.colorFamily,
    `rgb(${c.meanRgb.r},${c.meanRgb.g},${c.meanRgb.b})`,
    `hsv(${c.meanHsv.h},${c.meanHsv.s}%,${c.meanHsv.v}%)`,
    c.confidence,
  ]);

  rows.push([]);
  rows.push(['Summary Engine', analysis.summary.engine]);
  rows.push(['Currency', analysis.summary.currency]);
  rows.push(['Total Coins', analysis.summary.totalCoins]);
  rows.push(['Total Monetary Value', analysis.summary.totalValueFormatted]);

  const csvContent = [headers, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\n');
  triggerDownload(csvContent, `coin-analysis-${analysis.summary.currency.toLowerCase()}.csv`, 'text/csv;charset=utf-8;');
}

export function exportLedgerToCsv(entries: LedgerEntry[]): void {
  const headers = [
    'Scan ID',
    'Timestamp',
    'Source Name',
    'Source Type',
    'Currency',
    'Total Coins',
    'Total Value',
    'Mean Circularity',
  ];

  const rows = entries.map((e) => [
    e.id,
    e.timestamp,
    e.sourceName,
    e.sourceType,
    e.currency,
    e.totalCoins,
    e.totalValueFormatted,
    e.meanCircularity,
  ]);

  const csvContent = [headers, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\n');
  triggerDownload(csvContent, 'coin-scan-ledger.csv', 'text/csv;charset=utf-8;');
}

function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
