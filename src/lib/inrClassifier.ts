import { INR_DENOMINATIONS, INR_SPECS, formatINR } from './inrSpecs';
import type {
  DetectedInrCoin,
  HsvColor,
  HundiSummary,
  InrBreakdownRow,
  InrDenomination,
  MetallicFinish,
  RawInrDetection,
  RgbColor,
  SeriesEra,
} from './hundiTypes';

export function rgbToHsv(rgb: RgbColor): HsvColor {
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  let h = 0;
  if (delta > 1e-6) {
    if (max === r) h = 60 * (((g - b) / delta) % 6);
    else if (max === g) h = 60 * ((b - r) / delta + 2);
    else h = 60 * ((r - g) / delta + 4);
  }
  if (h < 0) h += 360;

  return {
    h: Math.round(h * 10) / 10,
    s: Math.round((max === 0 ? 0 : (delta / max) * 100) * 10) / 10,
    v: Math.round(max * 1000) / 10,
  };
}

export function rgbToHex(rgb: RgbColor): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
}

export function computeBboxIou(
  a: [number, number, number, number],
  b: [number, number, number, number]
): number {
  const ax1 = a[0];
  const ay1 = a[1];
  const ax2 = a[0] + a[2];
  const ay2 = a[1] + a[3];

  const bx1 = b[0];
  const by1 = b[1];
  const bx2 = b[0] + b[2];
  const by2 = b[1] + b[3];

  const interX1 = Math.max(ax1, bx1);
  const interY1 = Math.max(ay1, by1);
  const interX2 = Math.min(ax2, bx2);
  const interY2 = Math.min(ay2, by2);

  const interW = Math.max(0, interX2 - interX1);
  const interH = Math.max(0, interY2 - interY1);
  const interArea = interW * interH;
  if (interArea <= 0) return 0;

  const areaA = Math.max(1, a[2] * a[3]);
  const areaB = Math.max(1, b[2] * b[3]);
  return interArea / (areaA + areaB - interArea);
}

export function applyNonMaxSuppression<
  T extends { bbox: [number, number, number, number]; score: number; radiusPx: number; cx: number; cy: number },
>(candidates: T[], iouThreshold = 0.45): T[] {
  const sorted = [...candidates].sort((a, b) => b.score - a.score);
  const kept: T[] = [];

  for (const cand of sorted) {
    const overlaps = kept.some((existing) => {
      const iou = computeBboxIou(cand.bbox, existing.bbox);
      if (iou > iouThreshold) return true;
      const dist = Math.hypot(cand.cx - existing.cx, cand.cy - existing.cy);
      return dist < Math.max(existing.radiusPx, cand.radiusPx) * 0.85;
    });
    if (!overlaps) {
      kept.push(cand);
    }
  }
  return kept;
}

export function classifyInrMetallicFinish(det: RawInrDetection): MetallicFinish {
  const maxS = Math.max(det.coreHsv.s, det.ringHsv.s);
  const minS = Math.min(det.coreHsv.s, det.ringHsv.s);
  const satGap = Math.abs(det.coreHsv.s - det.ringHsv.s);

  // Tarnished bimetallic coins still preserve ring-vs-core chromatic/saturation separation
  const bimetallicThreshold = det.tarnishIndex > 0.45 ? 10 : 14;
  if (
    (det.bimetallicDelta >= bimetallicThreshold || satGap >= 11) &&
    maxS >= 14 &&
    minS <= 28
  ) {
    return 'bimetallic';
  }

  // Brass coins (₹5) sit in golden-yellow/amber hue band even under warm tarnish
  const warmHue = det.meanHsv.h >= 24 && det.meanHsv.h <= 66;
  const satFloor = det.tarnishIndex > 0.5 ? 18 : 22;
  if (warmHue && det.meanHsv.s >= satFloor) {
    return 'brass';
  }

  return 'steel_cupronickel';
}

function inferSeriesEra(
  denom: InrDenomination,
  det: RawInrDetection & { colorFamily: MetallicFinish },
  estimatedMm: number
): SeriesEra {
  if (denom === '20') return '2019–Present Grain Motif Series';
  if (denom === '0.50') return 'Early 2000s & Legacy Series';
  if (denom === '10') {
    if (det.tarnishIndex > 0.45) return '2007–2011 Hasta Mudra Series';
    return det.bimetallicDelta > 28 ? '2019–Present Grain Motif Series' : '2011–2018 Rupee Symbol Series';
  }
  if (denom === '5') {
    if (det.colorFamily === 'steel_cupronickel' || det.tarnishIndex > 0.55) {
      return 'Early 2000s & Legacy Series';
    }
    return estimatedMm > 23.4 ? '2011–2018 Rupee Symbol Series' : '2019–Present Grain Motif Series';
  }
  if (denom === '2') {
    if (estimatedMm >= 25.0) return 'Early 2000s & Legacy Series';
    return det.tarnishIndex > 0.45 ? '2011–2018 Rupee Symbol Series' : '2019–Present Grain Motif Series';
  }
  // ₹1
  if (estimatedMm >= 23.5) return 'Early 2000s & Legacy Series';
  return det.tarnishIndex > 0.45 ? '2011–2018 Rupee Symbol Series' : '2019–Present Grain Motif Series';
}

function finishMismatchPenalty(detected: MetallicFinish, target: MetallicFinish): number {
  if (detected === target) return 0;
  // Tarnished ₹10 can lose core-ring contrast and look slightly brassy or dull
  if (detected === 'brass' && target === 'bimetallic') return 0.16;
  if (detected === 'bimetallic' && target === 'brass') return 0.18;
  // Legacy thick ₹5 was cupronickel (steel_cupronickel)
  if (detected === 'steel_cupronickel' && target === 'brass') return 0.24;
  return 0.36;
}

export function classifyInrCoins(
  detections: RawInrDetection[],
  confidenceThreshold = 0.8
): {
  coins: DetectedInrCoin[];
  pxPerMm: number;
} {
  if (detections.length === 0) {
    return { coins: [], pxPerMm: 6.5 };
  }

  const finishes = detections.map((d) => classifyInrMetallicFinish(d));

  // Estimate global pxPerMm scale using anchor hypotheses from bimetallic/brass coins first, then steel
  const scaleHypotheses: number[] = [];
  detections.forEach((det, idx) => {
    const fin = finishes[idx];
    for (const denom of INR_DENOMINATIONS) {
      const spec = INR_SPECS[denom];
      if (finishMismatchPenalty(fin, spec.finish) <= 0.18 || detections.length === 1) {
        scaleHypotheses.push(det.diameterPx / spec.nominalDiameterMm);
      }
    }
  });

  if (scaleHypotheses.length === 0) {
    const largest = detections.reduce((a, b) => (b.diameterPx > a.diameterPx ? b : a));
    scaleHypotheses.push(largest.diameterPx / 27.0);
  }

  let bestScale = scaleHypotheses[0];
  let bestGlobalLoss = Number.POSITIVE_INFINITY;

  const scoreCandidateDenom = (
    det: RawInrDetection,
    fin: MetallicFinish,
    scale: number,
    denom: InrDenomination
  ): number => {
    const spec = INR_SPECS[denom];
    const estMm = det.diameterPx / scale;
    const sizeErr = Math.abs(estMm - spec.nominalDiameterMm) / spec.nominalDiameterMm;
    const fPenalty = finishMismatchPenalty(fin, spec.finish);

    // Shape discriminator between 12-edged ₹20 and circular ₹10 (both 27.0 mm bimetallic)
    let shapePenalty = 0;
    if (denom === '20') {
      shapePenalty = det.isDodecagonal ? -0.06 : 0.12;
    } else if (denom === '10') {
      shapePenalty = det.isDodecagonal ? 0.12 : -0.03;
    }

    return sizeErr + fPenalty + shapePenalty;
  };

  for (const scale of scaleHypotheses) {
    let totalLoss = 0;
    for (let i = 0; i < detections.length; i++) {
      let minLoss = Number.POSITIVE_INFINITY;
      for (const denom of INR_DENOMINATIONS) {
        const loss = scoreCandidateDenom(detections[i], finishes[i], scale, denom);
        if (loss < minLoss) minLoss = loss;
      }
      totalLoss += minLoss;
    }
    if (totalLoss < bestGlobalLoss) {
      bestGlobalLoss = totalLoss;
      bestScale = scale;
    }
  }

  const coins: DetectedInrCoin[] = detections.map((det, idx) => {
    const fin = finishes[idx];
    const scored = INR_DENOMINATIONS.map((denom) => ({
      denom,
      loss: scoreCandidateDenom(det, fin, bestScale, denom),
    })).sort((a, b) => a.loss - b.loss);

    const best = scored[0];
    const runnerUp = scored[1];
    const spec = INR_SPECS[best.denom];
    const estMm = Math.round((det.diameterPx / bestScale) * 100) / 100;

    // Confidence incorporates margin vs runner-up, fit error, circularity, and tarnish degradation
    const margin = Math.max(0, runnerUp.loss - best.loss);
    const positiveLoss = Math.max(0, best.loss);
    const baseConf = 0.95 - Math.min(0.32, positiveLoss * 1.4) + Math.min(0.04, margin * 0.25);
    const tarnishPenalty = det.tarnishIndex * 0.28;
    const confidence = Math.max(
      0.42,
      Math.min(0.99, Math.round((baseConf - tarnishPenalty) * 100) / 100)
    );

    const series_era = inferSeriesEra(best.denom, { ...det, colorFamily: fin } as RawInrDetection & {
      colorFamily: MetallicFinish;
    }, estMm);

    return {
      ...det,
      denomination: best.denom,
      denominationValue: spec.value,
      label: spec.label,
      shortLabel: spec.shortLabel,
      series_era,
      colorFamily: fin,
      estimatedDiameterMm: estMm,
      confidence,
      hexColor: rgbToHex(det.meanRgb),
      reviewStatus: confidence < confidenceThreshold ? 'needs_review' : 'auto_verified',
    };
  });

  return {
    coins,
    pxPerMm: Math.round(bestScale * 1000) / 1000,
  };
}

export function summarizeInrCoins(
  coins: DetectedInrCoin[],
  confidenceThreshold = 0.8,
  engine = 'python3'
): HundiSummary {
  const counts = new Map<InrDenomination, number>();
  for (const denom of INR_DENOMINATIONS) {
    counts.set(denom, 0);
  }

  let totalValuePaise = 0;
  let lowConfidenceCount = 0;
  let confSum = 0;
  let circSum = 0;

  for (const coin of coins) {
    counts.set(coin.denomination, (counts.get(coin.denomination) ?? 0) + 1);
    totalValuePaise += Math.round(coin.denominationValue * 100);
    confSum += coin.confidence;
    circSum += coin.circularity;
    if (coin.reviewStatus === 'needs_review' || (coin.reviewStatus !== 'human_verified' && coin.confidence < confidenceThreshold)) {
      lowConfidenceCount++;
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
    engine,
    totalCoins: coins.length,
    totalValue,
    totalValueFormatted: formatINR(totalValue),
    lowConfidenceCount,
    meanConfidence: coins.length > 0 ? Math.round((confSum / coins.length) * 1000) / 1000 : 0,
    meanCircularity: coins.length > 0 ? Math.round((circSum / coins.length) * 1000) / 1000 : 0,
    breakdown,
  };
}
