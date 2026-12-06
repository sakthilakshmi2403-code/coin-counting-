import { COIN_SPECS } from './coinSpecs';
import type {
  ClassifiedCoin,
  CoinSpec,
  ColorFamily,
  CurrencyCode,
  HsvColor,
  RawCoinDetection,
  RgbColor,
} from './types';

export function rgbToHsv(rgb: RgbColor): HsvColor {
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  let h = 0;
  if (delta > 1e-6) {
    if (max === r) {
      h = 60 * (((g - b) / delta) % 6);
    } else if (max === g) {
      h = 60 * ((b - r) / delta + 2);
    } else {
      h = 60 * ((r - g) / delta + 4);
    }
  }
  if (h < 0) h += 360;

  const s = max === 0 ? 0 : (delta / max) * 100;
  const v = max * 100;

  return {
    h: Math.round(h * 10) / 10,
    s: Math.round(s * 10) / 10,
    v: Math.round(v * 10) / 10,
  };
}

export function rgbToHex(rgb: RgbColor): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
}

export function classifyMetallicColor(
  meanHsv: HsvColor,
  coreHsv: HsvColor,
  ringHsv: HsvColor,
  bimetallicDelta: number
): ColorFamily {
  const maxS = Math.max(coreHsv.s, ringHsv.s);
  const minS = Math.min(coreHsv.s, ringHsv.s);
  const satGap = Math.abs(coreHsv.s - ringHsv.s);

  // Bimetallic coins exhibit a silver zone paired with a warm brass/gold zone
  if ((bimetallicDelta >= 15 || satGap >= 14) && maxS >= 18 && minS <= 24) {
    return 'bimetallic';
  }

  // Neutral metallic silver/nickel/steel
  if (meanHsv.s < 20) {
    return 'silver';
  }

  // Copper / bronze lies in reddish-amber hue band (0..31 deg or >=340 deg)
  if (meanHsv.h <= 31 || meanHsv.h >= 340) {
    return 'copper';
  }

  // Brass / Nordic gold lies in golden-yellow hue band (31..68 deg)
  if (meanHsv.h > 31 && meanHsv.h <= 68) {
    return 'brass';
  }

  return 'silver';
}

function colorPenalty(detected: ColorFamily, specColor: ColorFamily): number {
  if (detected === specColor) return 0;
  // Mild confusion between brass and bimetallic or copper and brass under warm lighting
  if (
    (detected === 'brass' && specColor === 'bimetallic') ||
    (detected === 'bimetallic' && specColor === 'brass')
  ) {
    return 0.14;
  }
  if (
    (detected === 'copper' && specColor === 'brass') ||
    (detected === 'brass' && specColor === 'copper')
  ) {
    return 0.18;
  }
  // Silver vs copper/brass/bimetallic is a strong mismatch
  return 0.35;
}

function scoreCoinAgainstSpec(
  coin: RawCoinDetection,
  detectedColor: ColorFamily,
  pxPerMm: number,
  spec: CoinSpec
): number {
  const estimatedMm = coin.diameterPx / pxPerMm;
  const relSizeError = Math.abs(estimatedMm - spec.diameterMm) / spec.diameterMm;
  const cPenalty = colorPenalty(detectedColor, spec.colorFamily);
  const rarityPenalty = spec.commonInCirculation ? 0 : 0.08;
  return relSizeError + cPenalty + rarityPenalty;
}

export interface ClassificationOptions {
  currency: CurrencyCode;
  referenceCode?: string | null; // Optional anchor spec for largest detected coin
  manualPxPerMm?: number | null;
}

export function classifyDetectedCoins(
  detections: RawCoinDetection[],
  options: ClassificationOptions
): {
  coins: ClassifiedCoin[];
  pxPerMm: number;
  calibrationMode: 'auto' | 'reference' | 'manual';
} {
  const specs = COIN_SPECS[options.currency];
  if (detections.length === 0) {
    return {
      coins: [],
      pxPerMm: options.manualPxPerMm && options.manualPxPerMm > 0 ? options.manualPxPerMm : 4.0,
      calibrationMode: options.manualPxPerMm ? 'manual' : 'auto',
    };
  }

  const detectedColors = detections.map((d) =>
    classifyMetallicColor(d.meanHsv, d.coreHsv, d.ringHsv, d.bimetallicDelta)
  );

  let chosenPxPerMm = 4.0;
  let calibrationMode: 'auto' | 'reference' | 'manual' = 'auto';

  if (options.manualPxPerMm && options.manualPxPerMm > 0) {
    chosenPxPerMm = options.manualPxPerMm;
    calibrationMode = 'manual';
  } else if (options.referenceCode) {
    const refSpec = specs.find((s) => s.code === options.referenceCode);
    if (refSpec) {
      const largest = detections.reduce((prev, curr) =>
        curr.diameterPx > prev.diameterPx ? curr : prev
      );
      chosenPxPerMm = largest.diameterPx / refSpec.diameterMm;
      calibrationMode = 'reference';
    }
  }

  if (calibrationMode === 'auto') {
    // Generate candidate pxPerMm hypotheses by pairing each coin with plausible specs
    let bestScore = Number.POSITIVE_INFINITY;
    let bestScale = 4.0;

    const candidateScales: number[] = [];
    for (let i = 0; i < detections.length; i++) {
      const det = detections[i];
      const detColor = detectedColors[i];
      for (const spec of specs) {
        if (!spec.commonInCirculation && detections.length > 1) continue;
        // Prioritize specs that match color or are close in color
        if (colorPenalty(detColor, spec.colorFamily) <= 0.18 || detections.length === 1) {
          candidateScales.push(det.diameterPx / spec.diameterMm);
        }
      }
    }

    // Fallback if all color filters skipped
    if (candidateScales.length === 0) {
      const largest = detections.reduce((prev, curr) =>
        curr.diameterPx > prev.diameterPx ? curr : prev
      );
      for (const spec of specs) {
        candidateScales.push(largest.diameterPx / spec.diameterMm);
      }
    }

    for (const scale of candidateScales) {
      let totalScore = 0;
      for (let j = 0; j < detections.length; j++) {
        let minCoinScore = Number.POSITIVE_INFINITY;
        for (const spec of specs) {
          const sc = scoreCoinAgainstSpec(detections[j], detectedColors[j], scale, spec);
          if (sc < minCoinScore) {
            minCoinScore = sc;
          }
        }
        totalScore += minCoinScore;
      }

      if (totalScore < bestScore) {
        bestScore = totalScore;
        bestScale = scale;
      }
    }

    chosenPxPerMm = bestScale;
  }

  const classified: ClassifiedCoin[] = detections.map((det, idx) => {
    const detColor = detectedColors[idx];
    let bestSpec = specs[0];
    let bestScore = Number.POSITIVE_INFINITY;

    for (const spec of specs) {
      const sc = scoreCoinAgainstSpec(det, detColor, chosenPxPerMm, spec);
      if (sc < bestScore) {
        bestScore = sc;
        bestSpec = spec;
      }
    }

    const estimatedDiameterMm = Math.round((det.diameterPx / chosenPxPerMm) * 100) / 100;
    const confidence = Math.max(0.45, Math.min(0.99, Math.round((1 - Math.min(bestScore, 0.55)) * 100) / 100));

    return {
      ...det,
      code: bestSpec.code,
      label: bestSpec.label,
      shortLabel: bestSpec.shortLabel,
      unitValue: bestSpec.unitValue,
      specDiameterMm: bestSpec.diameterMm,
      estimatedDiameterMm,
      colorFamily: detColor,
      confidence,
      hexColor: rgbToHex(det.meanRgb),
    };
  });

  return {
    coins: classified,
    pxPerMm: Math.round(chosenPxPerMm * 1000) / 1000,
    calibrationMode,
  };
}
