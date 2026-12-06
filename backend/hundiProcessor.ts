import sharp from 'sharp';
import { applyNonMaxSuppression, rgbToHsv } from '../src/lib/inrClassifier';
import type {
  HundiAnalysisConfig,
  ImageQualityReport,
  QualityWarning,
  RawInrDetection,
  RgbColor,
} from '../src/lib/hundiTypes';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cvPromise: Promise<any> | null = null;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function getCv(): Promise<any> {
  if (!cvPromise) {
    cvPromise = import('@techstark/opencv-js').then((m) => m.default ?? m);
  }
  return cvPromise;
}

export const DEFAULT_HUNDI_CONFIG: HundiAnalysisConfig = {
  filterType: 'gaussian',
  kernelSize: 5,
  houghParam1: 110,
  houghParam2: 23,
  minRadiusPx: 36,
  maxRadiusPx: 112,
  nmsIouThreshold: 0.45,
  confidenceThreshold: 0.8,
  useMockFallback: false,
};

function clampKernel(k: number): 3 | 5 | 7 {
  if (k <= 3) return 3;
  if (k <= 5) return 5;
  return 7;
}

function sampleRingStats(
  rgbData: Uint8Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number
): RgbColor {
  const x0 = Math.max(0, Math.floor(cx - rOuter));
  const x1 = Math.min(width - 1, Math.ceil(cx + rOuter));
  const y0 = Math.max(0, Math.floor(cy - rOuter));
  const y1 = Math.min(height - 1, Math.ceil(cy + rOuter));

  const rIn2 = rInner * rInner;
  const rOut2 = rOuter * rOuter;

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;

  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    const dy2 = dy * dy;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const d2 = dx * dx + dy2;
      if (d2 >= rIn2 && d2 <= rOut2) {
        const idx = (y * width + x) * 4;
        sumR += rgbData[idx];
        sumG += rgbData[idx + 1];
        sumB += rgbData[idx + 2];
        count++;
      }
    }
  }

  if (count === 0) return { r: 165, g: 165, b: 165 };
  return {
    r: Math.round(sumR / count),
    g: Math.round(sumG / count),
    b: Math.round(sumB / count),
  };
}

function sampleTarnishIndex(
  rgbData: Uint8Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  r: number
): number {
  const x0 = Math.max(0, Math.floor(cx - r * 0.78));
  const x1 = Math.min(width - 1, Math.ceil(cx + r * 0.78));
  const y0 = Math.max(0, Math.floor(cy - r * 0.78));
  const y1 = Math.min(height - 1, Math.ceil(cy + r * 0.78));
  const rMax2 = r * 0.78 * (r * 0.78);

  let count = 0;
  let darkPixels = 0;
  let lumaSum = 0;
  let lumaSqSum = 0;

  for (let y = y0; y <= y1; y += 2) {
    const dy = y - cy;
    for (let x = x0; x <= x1; x += 2) {
      const dx = x - cx;
      if (dx * dx + dy * dy <= rMax2) {
        const idx = (y * width + x) * 4;
        const luma = 0.299 * rgbData[idx] + 0.587 * rgbData[idx + 1] + 0.114 * rgbData[idx + 2];
        lumaSum += luma;
        lumaSqSum += luma * luma;
        if (luma < 85) darkPixels++;
        count++;
      }
    }
  }

  if (count === 0) return 0.1;
  const meanLuma = lumaSum / count;
  const variance = Math.max(0, lumaSqSum / count - meanLuma * meanLuma);
  const stdLuma = Math.sqrt(variance);
  const darkFrac = darkPixels / count;

  // Oxidized/tarnished coins have blotchy dark patches (high darkFrac + uneven luma)
  const score = Math.min(1, darkFrac * 0.85 + Math.max(0, (stdLuma - 28) / 55) * 0.35);
  return Math.round(score * 1000) / 1000;
}

function scoreRadialRimAndHarmonic12(
  gradX: Float32Array,
  gradY: Float32Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  r: number
): {
  rimCoverage: number;
  minQuadCoverage: number;
  signedPolarity: number;
  meanRadialGrad: number;
  rimScore: number;
  radialHarmonic12: number;
} {
  const samples = 144;
  let radialAlignedHits = 0;
  let posHits = 0;
  let negHits = 0;
  let radialMagSum = 0;
  let validSamples = 0;
  const quadHits = [0, 0, 0, 0];
  const quadTotal = [0, 0, 0, 0];
  const peakRadii: Array<{ theta: number; rPeak: number }> = [];

  for (let i = 0; i < samples; i++) {
    const theta = (2 * Math.PI * i) / samples;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const q = Math.min(3, Math.floor((i / samples) * 4));

    let bestRadialMag = 0;
    let bestSigned = 0;
    let wtSum = 0;
    let rSum = 0;
    let inBounds = false;

    for (let dr = -3; dr <= 6; dr += 0.5) {
      const px = Math.round(cx + (r + dr) * cos);
      const py = Math.round(cy + (r + dr) * sin);
      if (px >= 1 && px < width - 1 && py >= 1 && py < height - 1) {
        inBounds = true;
        const idx = py * width + px;
        const proj = gradX[idx] * cos + gradY[idx] * sin;
        const absProj = Math.abs(proj);
        if (absProj > bestRadialMag) {
          bestRadialMag = absProj;
          bestSigned = proj;
        }
        if (absProj > 50) {
          const wt = absProj * absProj;
          wtSum += wt;
          rSum += wt * (r + dr);
        }
      }
    }

    if (inBounds) {
      validSamples++;
      quadTotal[q]++;
      radialMagSum += bestRadialMag;
      peakRadii.push({ theta, rPeak: wtSum > 0 ? rSum / wtSum : r });
      if (bestRadialMag > 42) {
        radialAlignedHits++;
        quadHits[q]++;
        if (bestSigned > 0) posHits++;
        else negHits++;
      }
    }
  }

  if (validSamples === 0) {
    return {
      rimCoverage: 0,
      minQuadCoverage: 0,
      signedPolarity: 0,
      meanRadialGrad: 0,
      rimScore: 0,
      radialHarmonic12: 0,
    };
  }

  // Compute 12th radial harmonic modulation (characteristic of 12-edged ₹20 dodecagon)
  const meanPeakR = peakRadii.reduce((acc, p) => acc + p.rPeak, 0) / peakRadii.length;
  let cos12 = 0;
  let sin12 = 0;
  for (const pt of peakRadii) {
    const dev = pt.rPeak - meanPeakR;
    cos12 += dev * Math.cos(12 * pt.theta);
    sin12 += dev * Math.sin(12 * pt.theta);
  }
  const radialHarmonic12 =
    Math.round(((2 * Math.hypot(cos12, sin12)) / (peakRadii.length * Math.max(1, meanPeakR))) * 100000) /
    100000;

  const quadCovs = quadTotal.map((tot, idx) => (tot > 0 ? quadHits[idx] / tot : 0));
  const minQuadCoverage = Math.min(...quadCovs);
  const rimCoverage = radialAlignedHits / validSamples;
  const signedPolarity = Math.max(posHits, negHits) / validSamples;
  const meanRadialGrad = radialMagSum / validSamples;
  const rimScore = rimCoverage * 0.65 + Math.min(1, meanRadialGrad / 140) * 0.35;

  return {
    rimCoverage,
    minQuadCoverage,
    signedPolarity,
    meanRadialGrad,
    rimScore,
    radialHarmonic12,
  };
}

export interface HundiOpenCvOutput {
  imageWidth: number;
  imageHeight: number;
  originalDataUrl: string;
  preprocessedDataUrl: string;
  edgesDataUrl: string;
  detections: RawInrDetection[];
  quality: ImageQualityReport;
  preprocessMs: number;
  detectMs: number;
}

export async function runHundiOpenCvPipeline(
  imageBuffer: Buffer,
  partialConfig?: Partial<HundiAnalysisConfig>
): Promise<HundiOpenCvOutput> {
  const cfg: HundiAnalysisConfig = {
    ...DEFAULT_HUNDI_CONFIG,
    ...partialConfig,
    kernelSize: clampKernel(partialConfig?.kernelSize ?? DEFAULT_HUNDI_CONFIG.kernelSize),
  };

  const t0 = performance.now();

  const { data: rgbaRaw, info } = await sharp(imageBuffer)
    .rotate()
    .resize({ width: 960, height: 720, fit: 'inside', withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const width = info.width;
  const height = info.height;

  const originalPng = await sharp(rgbaRaw, {
    raw: { width, height, channels: 4 },
  })
    .png()
    .toBuffer();

  const cv = await getCv();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let srcRgba: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let gray: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let denoised: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let laplacian: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let edges: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let closedEdges: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let edgeContours: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let edgeHierarchy: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let morphKernel: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let gradX: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let gradY: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let circles: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let colorBlur: any = null;

  try {
    srcRgba = cv.matFromImageData({
      data: new Uint8ClampedArray(rgbaRaw.buffer, rgbaRaw.byteOffset, rgbaRaw.byteLength),
      width,
      height,
    });

    gray = new cv.Mat();
    cv.cvtColor(srcRgba, gray, cv.COLOR_RGBA2GRAY);

    // Image quality check: brightness, glare, Laplacian blur score
    const grayBytes = new Uint8Array(gray.data);
    let brightSum = 0;
    let glarePixels = 0;
    for (let i = 0; i < grayBytes.length; i += 4) {
      const val = grayBytes[i];
      brightSum += val;
      if (val >= 248) glarePixels++;
    }
    const sampledCount = Math.ceil(grayBytes.length / 4);
    const meanBrightness = Math.round((brightSum / sampledCount) * 10) / 10;
    const glareRatio = Math.round((glarePixels / sampledCount) * 1000) / 1000;

    laplacian = new cv.Mat();
    cv.Laplacian(gray, laplacian, cv.CV_64F);
    const meanMat = new cv.Mat();
    const stddevMat = new cv.Mat();
    cv.meanStdDev(laplacian, meanMat, stddevMat);
    const lapStd = stddevMat.data64F[0] || 0;
    const blurScore = Math.round(lapStd * lapStd * 10) / 10;
    meanMat.delete();
    stddevMat.delete();

    // 1. Noise removal preprocessing (bilateral preserves coin rims while suppressing steel tray scratches)
    denoised = new cv.Mat();
    const k = cfg.kernelSize;
    if (cfg.filterType === 'median') {
      cv.medianBlur(gray, denoised, k);
    } else if (cfg.filterType === 'bilateral') {
      cv.bilateralFilter(gray, denoised, k, k * 10, k * 10, cv.BORDER_DEFAULT);
    } else {
      cv.GaussianBlur(gray, denoised, new cv.Size(k, k), 1.4, 1.4, cv.BORDER_DEFAULT);
    }

    colorBlur = new cv.Mat();
    cv.GaussianBlur(srcRgba, colorBlur, new cv.Size(5, 5), 0, 0, cv.BORDER_DEFAULT);
    const colorBytes = new Uint8Array(colorBlur.data);

    edges = new cv.Mat();
    const lowThresh = Math.max(18, Math.round(cfg.houghParam1 * 0.35));
    cv.Canny(denoised, edges, lowThresh, cfg.houghParam1, 3, false);

    gradX = new cv.Mat();
    gradY = new cv.Mat();
    cv.Sobel(denoised, gradX, cv.CV_32F, 1, 0, 3, 1, 0, cv.BORDER_DEFAULT);
    cv.Sobel(denoised, gradY, cv.CV_32F, 0, 1, 3, 1, 0, cv.BORDER_DEFAULT);
    const gradXData = new Float32Array(gradX.data32F);
    const gradYData = new Float32Array(gradY.data32F);

    const tPre = performance.now();

    const preprocessedPng = await sharp(Buffer.from(denoised.data), {
      raw: { width, height, channels: 1 },
    })
      .png()
      .toBuffer();

    const edgeBytes = new Uint8Array(edges.data);
    const edgesPng = await sharp(Buffer.from(edgeBytes), {
      raw: { width, height, channels: 1 },
    })
      .png()
      .toBuffer();

    // 2. OpenCV Contour + Hough Coin Localization
    const tDetStart = performance.now();
    closedEdges = new cv.Mat();
    morphKernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5));
    cv.morphologyEx(edges, closedEdges, cv.MORPH_CLOSE, morphKernel);

    edgeContours = new cv.MatVector();
    edgeHierarchy = new cv.Mat();
    cv.findContours(closedEdges, edgeContours, edgeHierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

    interface Candidate {
      cx: number;
      cy: number;
      r: number;
      bbox: [number, number, number, number];
      score: number;
      rimCoverage: number;
      radialHarmonic12: number;
      contourCirc: number | null;
      source: 'contour' | 'hough';
    }

    const rawCandidates: Candidate[] = [];

    const evaluateCandidate = (
      cx: number,
      cy: number,
      r: number,
      source: 'contour' | 'hough',
      contourCirc: number | null = null
    ) => {
      if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(r)) return;
      if (r < cfg.minRadiusPx || r > cfg.maxRadiusPx) return;
      if (cx - r * 0.85 < 0 || cy - r * 0.85 < 0 || cx + r * 0.85 > width || cy + r * 0.85 > height) {
        return;
      }

      const {
        rimCoverage,
        minQuadCoverage,
        signedPolarity,
        meanRadialGrad,
        rimScore,
        radialHarmonic12,
      } = scoreRadialRimAndHarmonic12(gradXData, gradYData, width, height, cx, cy, r);

      const coreRgb = sampleRingStats(colorBytes, width, height, cx, cy, 0, r * 0.38);
      const innerRgb = sampleRingStats(colorBytes, width, height, cx, cy, 0, r * 0.85);
      const outerRgb = sampleRingStats(colorBytes, width, height, cx, cy, r * 1.08, r * 1.24);
      const fgContrast = Math.hypot(
        innerRgb.r - outerRgb.r,
        innerRgb.g - outerRgb.g,
        innerRgb.b - outerRgb.b
      );
      const coreContrast = Math.hypot(
        coreRgb.r - outerRgb.r,
        coreRgb.g - outerRgb.g,
        coreRgb.b - outerRgb.b
      );

      const hasStrongSteelRim = rimCoverage >= 0.92 && meanRadialGrad >= 160;
      if (
        rimCoverage < 0.84 ||
        minQuadCoverage < 0.65 ||
        signedPolarity < 0.48 ||
        meanRadialGrad < 118 ||
        (!hasStrongSteelRim && (fgContrast < 8 || coreContrast < 6))
      ) {
        return;
      }

      // Reject empty dark background patches that clip nearby coins
      const coreLuma = 0.299 * coreRgb.r + 0.587 * coreRgb.g + 0.114 * coreRgb.b;
      const outerLuma = 0.299 * outerRgb.r + 0.587 * outerRgb.g + 0.114 * outerRgb.b;
      if (coreLuma < 52 && outerLuma > coreLuma + 22) {
        return;
      }

      const x = Math.max(0, Math.round(cx - r));
      const y = Math.max(0, Math.round(cy - r));
      const w = Math.min(width - x, Math.round(r * 2));
      const h = Math.min(height - y, Math.round(r * 2));

      const score =
        rimScore +
        Math.min(0.2, fgContrast / 200) +
        (source === 'hough' ? 0.06 : 0);

      rawCandidates.push({
        cx,
        cy,
        r,
        bbox: [x, y, w, h],
        score,
        rimCoverage,
        radialHarmonic12,
        contourCirc,
        source,
      });
    };

    for (let i = 0; i < edgeContours.size(); i++) {
      const cnt = edgeContours.get(i);
      try {
        const rect = cv.boundingRect(cnt);
        if (rect.width >= cfg.minRadiusPx * 1.8 && rect.height >= cfg.minRadiusPx * 1.8) {
          const aspect = Math.min(rect.width, rect.height) / Math.max(rect.width, rect.height);
          if (aspect >= 0.82) {
            const circle = cv.minEnclosingCircle(cnt);
            const encArea = Math.PI * circle.radius * circle.radius;
            const cntArea = cv.contourArea(cnt);
            const perim = cv.arcLength(cnt, true);
            const circ = perim > 0 ? Math.min(0.999, (4 * Math.PI * cntArea) / (perim * perim)) : 0.9;
            if (cntArea / encArea >= 0.72 && circ >= 0.82) {
              evaluateCandidate(circle.center.x, circle.center.y, circle.radius, 'contour', circ);
            }
          }
        }
      } finally {
        cnt.delete();
      }
    }

    circles = new cv.Mat();
    const minDist = Math.max(22, Math.round(cfg.minRadiusPx * 1.75));
    cv.HoughCircles(
      denoised,
      circles,
      cv.HOUGH_GRADIENT,
      1.15,
      minDist,
      cfg.houghParam1,
      cfg.houghParam2,
      cfg.minRadiusPx,
      cfg.maxRadiusPx
    );

    for (let i = 0; i < circles.cols; i++) {
      const cx = circles.data32F[i * 3];
      const cy = circles.data32F[i * 3 + 1];
      const r = circles.data32F[i * 3 + 2];
      evaluateCandidate(cx, cy, r, 'hough', null);
    }

    // Group concentric candidates first so outer coin rims win over inner bimetallic rings,
    // then sort globally by score for IoU NMS
    const sortedByRadius = [...rawCandidates].sort((a, b) => b.r - a.r);
    const outerDeduped: Candidate[] = [];
    for (const cand of sortedByRadius) {
      const concentricWithLarger = outerDeduped.find((existing) => {
        const dist = Math.hypot(cand.cx - existing.cx, cand.cy - existing.cy);
        return dist < Math.max(existing.r, cand.r) * 0.62;
      });
      if (!concentricWithLarger) {
        outerDeduped.push(cand);
      } else if (
        Math.abs(cand.r - concentricWithLarger.r) / concentricWithLarger.r < 0.14 &&
        cand.source === 'hough' &&
        concentricWithLarger.source === 'contour'
      ) {
        // Replace slightly-dilated contour circle with exact Hough rim circle
        const idx = outerDeduped.indexOf(concentricWithLarger);
        outerDeduped[idx] = cand;
      }
    }

    const nmsReady = outerDeduped.map((c) => ({ ...c, radiusPx: c.r }));
    const nmsKept = applyNonMaxSuppression(nmsReady, cfg.nmsIouThreshold);

    const maxR = nmsKept.reduce((m, c) => Math.max(m, c.r), 0);
    const sizeFiltered =
      nmsKept.length >= 2 ? nmsKept.filter((c) => c.r >= maxR * 0.58) : nmsKept;

    sizeFiltered.sort((a, b) => {
      const rowDiff = Math.abs(a.cy - b.cy);
      if (rowDiff > Math.min(a.r, b.r) * 1.1) return a.cy - b.cy;
      return a.cx - b.cx;
    });

    const detections: RawInrDetection[] = sizeFiltered.map((cand, index) => {
      const { cx, cy, r } = cand;
      let circularity =
        cand.contourCirc !== null
          ? Math.round(cand.contourCirc * 1000) / 1000
          : Math.round(Math.max(0.84, Math.min(0.985, 0.8 + cand.rimCoverage * 0.19)) * 1000) /
            1000;

      // Local ROI Otsu check for tighter circularity
      const pad = Math.round(r * 1.22);
      const x0 = Math.max(0, Math.floor(cx - pad));
      const y0 = Math.max(0, Math.floor(cy - pad));
      const x1 = Math.min(width, Math.ceil(cx + pad));
      const y1 = Math.min(height, Math.ceil(cy + pad));
      const rw = x1 - x0;
      const rh = y1 - y0;

      if (rw > 16 && rh > 16) {
        const roiRect = new cv.Rect(x0, y0, rw, rh);
        const roiGray = denoised.roi(roiRect);
        const roiMask = new cv.Mat();
        const roiMorphed = new cv.Mat();
        const kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5));
        const contours = new cv.MatVector();
        const hierarchy = new cv.Mat();

        try {
          const bgRgb = sampleRingStats(colorBytes, width, height, cx, cy, r * 1.08, r * 1.24);
          const coinRgb = sampleRingStats(colorBytes, width, height, cx, cy, 0, r * 0.8);
          const coinLuma = 0.299 * coinRgb.r + 0.587 * coinRgb.g + 0.114 * coinRgb.b;
          const bgLuma = 0.299 * bgRgb.r + 0.587 * bgRgb.g + 0.114 * bgRgb.b;
          const threshType =
            coinLuma >= bgLuma ? cv.THRESH_BINARY + cv.THRESH_OTSU : cv.THRESH_BINARY_INV + cv.THRESH_OTSU;
          cv.threshold(roiGray, roiMask, 0, 255, threshType);
          cv.morphologyEx(roiMask, roiMorphed, cv.MORPH_CLOSE, kernel);
          cv.findContours(roiMorphed, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

          const expectedArea = Math.PI * r * r;
          let bestAreaDiff = Number.POSITIVE_INFINITY;
          for (let ci = 0; ci < contours.size(); ci++) {
            const cnt = contours.get(ci);
            const area = cv.contourArea(cnt);
            if (area > expectedArea * 0.6 && area < expectedArea * 1.35) {
              const diff = Math.abs(area - expectedArea);
              if (diff < bestAreaDiff) {
                bestAreaDiff = diff;
                const perim = cv.arcLength(cnt, true);
                if (perim > 0) {
                  const rawCirc = (4 * Math.PI * area) / (perim * perim);
                  if (rawCirc >= 0.72) {
                    circularity = Math.round(Math.min(0.999, rawCirc) * 1000) / 1000;
                  }
                }
              }
            }
            cnt.delete();
          }
        } finally {
          roiGray.delete();
          roiMask.delete();
          roiMorphed.delete();
          kernel.delete();
          contours.delete();
          hierarchy.delete();
        }
      }

      const meanRgb = sampleRingStats(colorBytes, width, height, cx, cy, 0, r * 0.85);
      const coreRgb = sampleRingStats(colorBytes, width, height, cx, cy, 0, r * 0.44);
      const ringRgb = sampleRingStats(colorBytes, width, height, cx, cy, r * 0.72, r * 0.91);

      const meanHsv = rgbToHsv(meanRgb);
      const coreHsv = rgbToHsv(coreRgb);
      const ringHsv = rgbToHsv(ringRgb);

      const satDiff = Math.abs(coreHsv.s - ringHsv.s);
      const rgbDiff = Math.hypot(coreRgb.r - ringRgb.r, coreRgb.g - ringRgb.g, coreRgb.b - ringRgb.b);
      const bimetallicDelta = Math.round((satDiff * 0.85 + rgbDiff * 0.12) * 10) / 10;
      const tarnishIndex = sampleTarnishIndex(colorBytes, width, height, cx, cy, r);

      // 12-edged ₹20 exhibits stronger 12th radial harmonic modulation across its perimeter
      const isDodecagonal = cand.radialHarmonic12 >= 0.0035;

      return {
        id: index + 1,
        bbox: cand.bbox,
        cx: Math.round(cx * 10) / 10,
        cy: Math.round(cy * 10) / 10,
        radiusPx: Math.round(r * 10) / 10,
        diameterPx: Math.round(r * 2 * 10) / 10,
        areaPx: Math.round(Math.PI * r * r),
        circularity,
        radialHarmonic12: cand.radialHarmonic12,
        isDodecagonal,
        tarnishIndex,
        meanRgb,
        meanHsv,
        coreHsv,
        ringHsv,
        bimetallicDelta,
      };
    });

    const warnings: QualityWarning[] = [];
    if (blurScore < 65) {
      warnings.push({
        code: 'LOW_SHARPNESS',
        severity: 'warning',
        message: `Image sharpness is low (Laplacian variance ${blurScore}). Hold camera steady for crisp rim detection.`,
      });
    }
    if (meanBrightness < 55) {
      warnings.push({
        code: 'LOW_LIGHT',
        severity: 'warning',
        message: `Underexposed frame (mean luminance ${meanBrightness}/255). Increase overhead lighting for tarnished coins.`,
      });
    }
    if (glareRatio > 0.12) {
      warnings.push({
        code: 'HIGH_GLARE',
        severity: 'warning',
        message: `Specular glare detected across ${(glareRatio * 100).toFixed(1)}% of pixels. Use diffused lighting.`,
      });
    }
    const tarnishedCount = detections.filter((d) => d.tarnishIndex >= 0.45).length;
    if (tarnishedCount > 0) {
      warnings.push({
        code: 'TARNISHED_COINS',
        severity: 'info',
        message: `${tarnishedCount} coin${tarnishedCount > 1 ? 's exhibit' : ' exhibits'} oxidation or surface wear; verify flagged items.`,
      });
    }
    if (detections.length >= 25) {
      warnings.push({
        code: 'OVERCROWDED',
        severity: 'warning',
        message: `High tray density (${detections.length} coins). Spread overlapping coins into a single layer if any are missed.`,
      });
    }

    const tEnd = performance.now();

    return {
      imageWidth: width,
      imageHeight: height,
      originalDataUrl: `data:image/png;base64,${originalPng.toString('base64')}`,
      preprocessedDataUrl: `data:image/png;base64,${preprocessedPng.toString('base64')}`,
      edgesDataUrl: `data:image/png;base64,${edgesPng.toString('base64')}`,
      detections,
      quality: {
        blurScore,
        meanBrightness,
        glareRatio,
        warnings,
      },
      preprocessMs: Math.round(tPre - t0),
      detectMs: Math.round(tEnd - tDetStart),
    };
  } finally {
    srcRgba?.delete();
    gray?.delete();
    denoised?.delete();
    laplacian?.delete();
    edges?.delete();
    closedEdges?.delete();
    edgeContours?.delete();
    edgeHierarchy?.delete();
    morphKernel?.delete();
    gradX?.delete();
    gradY?.delete();
    circles?.delete();
    colorBlur?.delete();
  }
}
