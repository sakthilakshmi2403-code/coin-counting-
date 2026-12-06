export type CurrencyCode = 'USD' | 'EUR' | 'INR' | 'GBP';

export type ColorFamily = 'silver' | 'copper' | 'brass' | 'bimetallic';

export type NoiseFilterType = 'gaussian' | 'median' | 'bilateral';

export interface CoinSpec {
  code: string;
  currency: CurrencyCode;
  label: string;
  shortLabel: string;
  unitValue: number;
  diameterMm: number;
  colorFamily: ColorFamily;
  commonInCirculation: boolean;
}

export interface HsvColor {
  h: number; // 0 - 360
  s: number; // 0 - 100
  v: number; // 0 - 100
}

export interface RgbColor {
  r: number; // 0 - 255
  g: number; // 0 - 255
  b: number; // 0 - 255
}

export interface RawCoinDetection {
  id: number;
  cx: number;
  cy: number;
  radiusPx: number;
  diameterPx: number;
  areaPx: number;
  circularity: number;
  aspectRatio: number;
  meanRgb: RgbColor;
  meanHsv: HsvColor;
  coreHsv: HsvColor;
  ringHsv: HsvColor;
  bimetallicDelta: number;
}

export interface ClassifiedCoin extends RawCoinDetection {
  code: string;
  label: string;
  shortLabel: string;
  unitValue: number;
  specDiameterMm: number;
  estimatedDiameterMm: number;
  colorFamily: ColorFamily;
  confidence: number;
  hexColor: string;
}

export interface DenominationBreakdown {
  code: string;
  label: string;
  unitValue: number;
  unitValueFormatted: string;
  count: number;
  subtotal: number;
  subtotalFormatted: string;
  valueSharePct: number;
  countSharePct: number;
  colorFamily: ColorFamily;
  diameterMm: number;
}

export interface PythonSummary {
  engine: string;
  currency: CurrencyCode;
  currencySymbol: string;
  totalCoins: number;
  totalValue: number;
  totalValueFormatted: string;
  dominantDenomination: {
    code: string;
    label: string;
    count: number;
  } | null;
  breakdown: DenominationBreakdown[];
  statistics: {
    meanCircularity: number;
    meanConfidence: number;
    minRadiusPx: number;
    maxRadiusPx: number;
    colorDistribution: Record<string, number>;
  };
}

export interface PreprocessConfig {
  filterType: NoiseFilterType;
  kernelSize: 3 | 5 | 7 | 9;
  claheClip: number;
  houghParam1: number; // Canny high threshold
  houghParam2: number; // Accumulator center threshold
  minRadiusPx: number;
  maxRadiusPx: number;
  minDistFactor: number;
}

export interface AnalysisResult {
  imageWidth: number;
  imageHeight: number;
  pxPerMm: number;
  calibrationMode: 'auto' | 'reference' | 'manual';
  preprocessedDataUrl: string;
  edgesDataUrl: string;
  originalDataUrl: string;
  coins: ClassifiedCoin[];
  summary: PythonSummary;
  pipelineTimingMs: {
    preprocess: number;
    opencvDetect: number;
    classify: number;
    pythonCalc: number;
    total: number;
  };
}

export interface LedgerEntry {
  id: string;
  timestamp: string;
  sourceName: string;
  sourceType: 'upload' | 'webcam' | 'sample';
  currency: CurrencyCode;
  totalCoins: number;
  totalValue: number;
  totalValueFormatted: string;
  meanCircularity: number;
  breakdown: DenominationBreakdown[];
}
