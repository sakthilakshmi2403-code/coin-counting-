export type InrDenomination = '20' | '10' | '5' | '2' | '1' | '0.50';

export type SeriesEra =
  | '2019–Present Grain Motif Series'
  | '2011–2018 Rupee Symbol Series'
  | '2007–2011 Hasta Mudra Series'
  | 'Early 2000s & Legacy Series';

export type MetallicFinish = 'bimetallic' | 'brass' | 'steel_cupronickel';

export type NoiseFilterMode = 'bilateral' | 'gaussian' | 'median';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HsvColor {
  h: number;
  s: number;
  v: number;
}

export interface RawInrDetection {
  id: number;
  bbox: [number, number, number, number]; // [x, y, width, height]
  cx: number;
  cy: number;
  radiusPx: number;
  diameterPx: number;
  areaPx: number;
  circularity: number;
  radialHarmonic12: number; // Higher indicates 12-edged dodecagonal ₹20 profile
  isDodecagonal: boolean;
  tarnishIndex: number; // 0 (clean) -> 1 (heavily tarnished/oxidized)
  meanRgb: RgbColor;
  meanHsv: HsvColor;
  coreHsv: HsvColor;
  ringHsv: HsvColor;
  bimetallicDelta: number;
}

export interface DetectedInrCoin extends RawInrDetection {
  denomination: InrDenomination;
  denominationValue: number;
  label: string;
  shortLabel: string;
  series_era: SeriesEra;
  colorFamily: MetallicFinish;
  estimatedDiameterMm: number;
  confidence: number;
  hexColor: string;
  reviewStatus: 'auto_verified' | 'needs_review' | 'human_verified';
  originalDenomination?: InrDenomination;
}

export interface QualityWarning {
  code: 'LOW_SHARPNESS' | 'LOW_LIGHT' | 'HIGH_GLARE' | 'OVERCROWDED' | 'TARNISHED_COINS';
  severity: 'warning' | 'info';
  message: string;
}

export interface ImageQualityReport {
  blurScore: number;
  meanBrightness: number;
  glareRatio: number;
  warnings: QualityWarning[];
}

export interface InrBreakdownRow {
  denomination: InrDenomination;
  label: string;
  shortLabel: string;
  unitValue: number;
  count: number;
  subtotal: number;
  subtotalFormatted: string;
  valueSharePct: number;
}

export interface HundiSummary {
  engine: string;
  totalCoins: number;
  totalValue: number;
  totalValueFormatted: string;
  lowConfidenceCount: number;
  meanConfidence: number;
  meanCircularity: number;
  breakdown: InrBreakdownRow[];
}

export interface HundiAnalysisConfig {
  filterType: NoiseFilterMode;
  kernelSize: 3 | 5 | 7;
  houghParam1: number;
  houghParam2: number;
  minRadiusPx: number;
  maxRadiusPx: number;
  nmsIouThreshold: number;
  confidenceThreshold: number; // 0.50 - 0.95 (default 0.80)
  useMockFallback: boolean;
}

export interface AnalyzeCoinsResponse {
  imageWidth: number;
  imageHeight: number;
  pxPerMm: number;
  mode: 'opencv_python' | 'mock_fallback';
  originalDataUrl: string;
  preprocessedDataUrl: string;
  edgesDataUrl: string;
  coins: DetectedInrCoin[];
  summary: HundiSummary;
  quality: ImageQualityReport;
  warnings: QualityWarning[];
  pipelineTimingMs: {
    preprocess: number;
    detect: number;
    classify: number;
    pythonCalc: number;
    total: number;
  };
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  trayNumber: number;
  action: 'reassigned' | 'confirmed' | 'removed' | 'tray_committed';
  details: string;
}

export interface TrayRecord {
  id: string;
  trayNumber: number;
  timestamp: string;
  sourceName: string;
  totalCoins: number;
  totalValue: number;
  totalValueFormatted: string;
  breakdown: InrBreakdownRow[];
  correctedCount: number;
}

export interface HundiSession {
  sessionId: string;
  templeName: string;
  hundiId: string;
  counterName: string;
  verifierName: string;
  startedAt: string;
  trays: TrayRecord[];
  auditTrail: AuditEvent[];
}
