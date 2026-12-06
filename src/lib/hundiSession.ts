import { INR_DENOMINATIONS, INR_SPECS, formatINR } from './inrSpecs';
import type {
  DetectedInrCoin,
  HundiSession,
  InrBreakdownRow,
  InrDenomination,
  TrayRecord,
} from './hundiTypes';

export interface SessionTotals {
  trayCount: number;
  totalCoins: number;
  totalValue: number;
  totalValueFormatted: string;
  totalCorrected: number;
  breakdown: InrBreakdownRow[];
}

export function applyCoinReassignment(
  coins: DetectedInrCoin[],
  coinId: number,
  newDenom: InrDenomination
): DetectedInrCoin[] {
  const spec = INR_SPECS[newDenom];
  return coins.map((coin) => {
    if (coin.id !== coinId) return coin;
    return {
      ...coin,
      originalDenomination: coin.originalDenomination ?? coin.denomination,
      denomination: newDenom,
      denominationValue: spec.value,
      label: spec.label,
      shortLabel: spec.shortLabel,
      reviewStatus: 'human_verified',
      confidence: Math.max(coin.confidence, 0.99),
    };
  });
}

export function confirmCoinReview(coins: DetectedInrCoin[], coinId: number): DetectedInrCoin[] {
  return coins.map((coin) => {
    if (coin.id !== coinId) return coin;
    return {
      ...coin,
      reviewStatus: 'human_verified',
      confidence: Math.max(coin.confidence, 0.98),
    };
  });
}

export function removeCoinDetection(coins: DetectedInrCoin[], coinId: number): DetectedInrCoin[] {
  return coins.filter((coin) => coin.id !== coinId);
}

export function applyThresholdStatus(
  coins: DetectedInrCoin[],
  confidenceThreshold: number
): DetectedInrCoin[] {
  return coins.map((coin) => {
    if (coin.reviewStatus === 'human_verified') return coin;
    return {
      ...coin,
      reviewStatus: coin.confidence < confidenceThreshold ? 'needs_review' : 'auto_verified',
    };
  });
}

export function aggregateSessionTrays(trays: TrayRecord[]): SessionTotals {
  const counts = new Map<InrDenomination, number>();
  for (const denom of INR_DENOMINATIONS) {
    counts.set(denom, 0);
  }

  let totalCoins = 0;
  let totalValuePaise = 0;
  let totalCorrected = 0;

  for (const tray of trays) {
    totalCoins += tray.totalCoins;
    totalCorrected += tray.correctedCount;
    for (const row of tray.breakdown) {
      counts.set(row.denomination, (counts.get(row.denomination) ?? 0) + row.count);
      totalValuePaise += row.count * Math.round(INR_SPECS[row.denomination].value * 100);
    }
  }

  const totalValue = totalValuePaise / 100;
  const breakdown: InrBreakdownRow[] = [];

  for (const denom of INR_DENOMINATIONS) {
    const count = counts.get(denom) ?? 0;
    if (count === 0) continue;
    const spec = INR_SPECS[denom];
    const subtotalPaise = count * Math.round(spec.value * 100);
    const subtotal = subtotalPaise / 100;
    const valueSharePct =
      totalValuePaise > 0 ? Math.round((subtotalPaise / totalValuePaise) * 1000) / 10 : 0;

    breakdown.push({
      denomination: denom,
      label: spec.label,
      shortLabel: spec.shortLabel,
      unitValue: spec.value,
      count,
      subtotal,
      subtotalFormatted: formatINR(subtotal),
      valueSharePct,
    });
  }

  return {
    trayCount: trays.length,
    totalCoins,
    totalValue,
    totalValueFormatted: formatINR(totalValue),
    totalCorrected,
    breakdown,
  };
}

function csvEscape(value: string | number): string {
  const s = String(value ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildSessionCsv(session: HundiSession): string {
  const totals = aggregateSessionTrays(session.trays);
  const lines: string[] = [];

  lines.push('HUNDIVISION TEMPLE HUNDI AUDIT LEDGER');
  lines.push(`Session ID,${csvEscape(session.sessionId)}`);
  lines.push(`Temple / Trust,${csvEscape(session.templeName || 'Temple Trust')}`);
  lines.push(`Hundi Box ID,${csvEscape(session.hundiId)}`);
  lines.push(`Counter Staff,${csvEscape(session.counterName || 'Unassigned')}`);
  lines.push(`Verifier Staff,${csvEscape(session.verifierName || 'Unassigned')}`);
  lines.push(`Started At,${csvEscape(session.startedAt)}`);
  lines.push(`Committed Trays,${totals.trayCount}`);
  lines.push(`Session Total Coins,${totals.totalCoins}`);
  lines.push(`Session Grand Total INR,${csvEscape(totals.totalValueFormatted)}`);
  lines.push('');

  lines.push('CUMULATIVE DENOMINATION BREAKDOWN');
  lines.push('Denomination,Unit Value (INR),Count,Subtotal (INR),Share (%)');
  for (const row of totals.breakdown) {
    lines.push(
      [
        csvEscape(row.label),
        row.unitValue.toFixed(2),
        row.count,
        csvEscape(row.subtotalFormatted),
        row.valueSharePct.toFixed(1),
      ].join(',')
    );
  }
  lines.push('');

  lines.push('TRAY-BY-TRAY HISTORY');
  lines.push('Tray #,Timestamp,Source,Coins,Manual Corrections,Tray Total (INR),Breakdown Summary');
  for (const tray of session.trays) {
    const summaryStr = tray.breakdown.map((b) => `${b.shortLabel} x${b.count}`).join('; ');
    lines.push(
      [
        tray.trayNumber,
        csvEscape(tray.timestamp),
        csvEscape(tray.sourceName),
        tray.totalCoins,
        tray.correctedCount,
        csvEscape(tray.totalValueFormatted),
        csvEscape(summaryStr),
      ].join(',')
    );
  }
  lines.push('');

  lines.push('AUDIT TRAIL EVENTS');
  lines.push('Timestamp,Tray #,Action,Details');
  for (const ev of session.auditTrail) {
    lines.push(
      [csvEscape(ev.timestamp), ev.trayNumber, csvEscape(ev.action), csvEscape(ev.details)].join(',')
    );
  }

  return lines.join('\n');
}
