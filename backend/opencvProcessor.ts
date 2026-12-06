import cvModule from '@techstark/opencv-js';
import sharp from 'sharp';
import { rgbToHsv } from '../src/lib/classifier';
import type { PreprocessConfig, RawCoinDetection, RgbColor } from '../src/lib/types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cvPromise: Promise<any> | null = null;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function getCv(): Promise<any> {
  if (!cvPromise) {
    cvPromise = Promise.resolve(cvModule as unknown);
  }
  return cvPromise;
}

export const DEFAULT_PREPROCESS_CONFIG: PreprocessConfig = {
  filterType: 'gaussian',
  kernelSize: 5,
  claheClip: 0,
  houghParam1: 110,
  houghParam2: 28,
  minRadiusPx: 28,
  maxRadiusPx: 125,
  minDistFactor: 1.8,
};

function clampKernel(k: number): 3 | 5 | 7 | 9 {
  if (k <= 3) return 3;
  if (k <= 5) return 5;
  if (k <= 7) return 7;
  return 9;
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

  if (count === 0) return { r: 180, g: 180, b: 180 };
  return {
    r: Math.round(sumR / count),
    g: Math.round(sumG / count),
    b: Math.round(sumB / count),
  };
}

function scoreRadialRim(
  gradX: Float32Array,
  gradY: Float32Array,
  edgeData: Uint8Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  r: number
): { rimCoverage: number; minQuadCoverage: number; meanRadialGrad: number; rimScore: number } {
  const samples = 60;
  let radialAlignedHits = 0;
  let radialMagSum = 0;
  let validSamples = 0;
  const quadHits = [0, 0, 0, 0];
  const quadTotal = [0, 0, 0, 0];

  for (let i = 0; i < samples; i++) {
    const theta = (2 * Math.PI * i) / samples;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const q = Math.min(3, Math.floor((i / samples) * 4));

    let bestRadialMag = 0;
    let hasEdge = false;
    let inBounds = false;

    for (let dr = -4; dr <= 4; dr++) {
      const px = Math.round(cx + (r + dr) * cos);
      const py = Math.round(cy + (r + dr) * sin);
      if (px >= 1 && px < width - 1 && py >= 1 && py < height - 1) {
        inBounds = true;
        const idx = py * width + px;
        const gx = gradX[idx];
        const gy = gradY[idx];
        const radialProj = Math.abs(gx * cos + gy * sin);
        if (radialProj > bestRadialMag) {
          bestRadialMag = radialProj;
        }
        if (edgeData[idx] > 0) {
          hasEdge = true;
        }
      }
    }

    if (inBounds) {
      validSamples++;
      quadTotal[q]++;
      radialMagSum += bestRadialMag;
      if (bestRadialMag > 34 || hasEdge) {
        radialAlignedHits++;
        quadHits[q]++;
      }
    }
  }

  if (validSamples === 0) {
    return { rimCoverage: 0, minQuadCoverage: 0, meanRadialGrad: 0, rimScore: 0 };
  }

  const quadCovs = quadTotal.map((tot, idx) => (tot > 0 ? quadHits[idx] / tot : 0));
  const minQuadCoverage = Math.min(...quadCovs);
  const rimCoverage = radialAlignedHits / validSamples;
  const meanRadialGrad = radialMagSum / validSamples;
  const rimScore = rimCoverage * 0.65 + Math.min(1, meanRadialGrad / 140) * 0.35;
  return { rimCoverage, minQuadCoverage, meanRadialGrad, rimScore };
}

export interface OpenCvPipelineOutput {
  imageWidth: number;
  imageHeight: number;
  originalDataUrl: string;
  preprocessedDataUrl: string;
  edgesDataUrl: string;
  detections: RawCoinDetection[];
  preprocessMs: number;
  detectMs: number;
}

export async function runOpenCvCoinPipeline(
  imageBuffer: Buffer,
  partialConfig?: Partial<PreprocessConfig>
): Promise<OpenCvPipelineOutput> {
  const cfg: PreprocessConfig = {
    ...DEFAULT_PREPROCESS_CONFIG,
    ...partialConfig,
    kernelSize: clampKernel(partialConfig?.kernelSize ?? DEFAULT_PREPROCESS_CONFIG.kernelSize),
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
  let enhanced: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let edges: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let closedEdges: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let edgeContours: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let edgeHierarchy: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let gradX: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let gradY: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let circles: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let colorBlur: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let morphKernel: any = null;

  try {
    srcRgba = cv.matFromImageData({
      data: new Uint8ClampedArray(rgbaRaw.buffer, rgbaRaw.byteOffset, rgbaRaw.byteLength),
      width,
      height,
    });

    gray = new cv.Mat();
    cv.cvtColor(srcRgba, gray, cv.COLOR_RGBA2GRAY);

    // 1. Noise removal preprocessing
    denoised = new cv.Mat();
    const k = cfg.kernelSize;
    if (cfg.filterType === 'median') {
      cv.medianBlur(gray, denoised, k);
    } else if (cfg.filterType === 'bilateral') {
      cv.bilateralFilter(gray, denoised, k, k * 12, k * 12, cv.BORDER_DEFAULT);
    } else {
      cv.GaussianBlur(gray, denoised, new cv.Size(k, k), 1.4, 1.4, cv.BORDER_DEFAULT);
    }

    // Optional CLAHE contrast normalization
    enhanced = new cv.Mat();
    if (cfg.claheClip > 0) {
      const clahe = new cv.CLAHE(cfg.claheClip, new cv.Size(8, 8));
      clahe.apply(denoised, enhanced);
      clahe.delete();
    } else {
      denoised.copyTo(enhanced);
    }

    // Smooth RGBA for clean colour feature extraction
    colorBlur = new cv.Mat();
    cv.GaussianBlur(srcRgba, colorBlur, new cv.Size(5, 5), 0, 0, cv.BORDER_DEFAULT);
    const colorBytes = new Uint8Array(colorBlur.data);

    // Edge map via Canny + Sobel radial gradient maps
    edges = new cv.Mat();
    const lowThresh = Math.max(18, Math.round(cfg.houghParam1 * 0.35));
    cv.Canny(enhanced, edges, lowThresh, cfg.houghParam1, 3, false);

    gradX = new cv.Mat();
    gradY = new cv.Mat();
    cv.Sobel(denoised, gradX, cv.CV_32F, 1, 0, 3, 1, 0, cv.BORDER_DEFAULT);
    cv.Sobel(denoised, gradY, cv.CV_32F, 0, 1, 3, 1, 0, cv.BORDER_DEFAULT);
    const gradXData = new Float32Array(gradX.data32F);
    const gradYData = new Float32Array(gradY.data32F);

    const tPre = performance.now();

    const preprocessedBytes = Buffer.from(enhanced.data);
    const preprocessedPng = await sharp(preprocessedBytes, {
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

    // 2A. OpenCV Contour-based outer coin silhouette candidates
    const tDetStart = performance.now();
    closedEdges = new cv.Mat();
    morphKernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(7, 7));
    cv.morphologyEx(edges, closedEdges, cv.MORPH_CLOSE, morphKernel);

    edgeContours = new cv.MatVector();
    edgeHierarchy = new cv.Mat();
    cv.findContours(closedEdges, edgeContours, edgeHierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

    interface CandidateCircle {
      cx: number;
      cy: number;
      r: number;
      rimCoverage: number;
      meanRadialGrad: number;
      rimScore: number;
      fgContrast: number;
      source: 'contour' | 'hough';
    }

    const rawCandidates: CandidateCircle[] = [];

    const evaluateCandidate = (cx: number, cy: number, r: number, source: 'contour' | 'hough') => {
      if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(r)) return;
      if (r < cfg.minRadiusPx || r > cfg.maxRadiusPx) return;
      if (cx - r * 0.85 < 0 || cy - r * 0.85 < 0 || cx + r * 0.85 > width || cy + r * 0.85 > height) {
        return;
      }

      const { rimCoverage, meanRadialGrad, rimScore } = scoreRadialRim(
        gradXData,
        gradYData,
        edgeBytes,
        width,
        height,
        cx,
        cy,
        r
      );

      const innerRgb = sampleRingStats(colorBytes, width, height, cx, cy, 0, r * 0.85);
      const outerRgb = sampleRingStats(colorBytes, width, height, cx, cy, r * 1.08, r * 1.26);
      const fgContrast = Math.hypot(
        innerRgb.r - outerRgb.r,
        innerRgb.g - outerRgb.g,
        innerRgb.b - outerRgb.b
      );

      // Strong validation prevents empty background textures from passing
      if (rimCoverage < 0.54 || meanRadialGrad < 34 || fgContrast < 20) {
        return;
      }

      rawCandidates.push({
        cx,
        cy,
        r,
        rimCoverage,
        meanRadialGrad,
        rimScore,
        fgContrast,
        source,
      });
    };

    for (let i = 0; i < edgeContours.size(); i++) {
      const cnt = edgeContours.get(i);
      try {
        const rect = cv.boundingRect(cnt);
        if (rect.width >= cfg.minRadiusPx * 1.8 && rect.height >= cfg.minRadiusPx * 1.8) {
          const aspect = Math.min(rect.width, rect.height) / Math.max(rect.width, rect.height);
          if (aspect >= 0.78) {
            const circle = cv.minEnclosingCircle(cnt);
            const encArea = Math.PI * circle.radius * circle.radius;
            const cntArea = cv.contourArea(cnt);
            if (cntArea / encArea >= 0.65) {
              evaluateCandidate(circle.center.x, circle.center.y, circle.radius, 'contour');
            }
          }
        }
      } finally {
        cnt.delete();
      }
    }

    // 2B. OpenCV Hough Circle detection (catches coins missed by external contour gaps)
    circles = new cv.Mat();
    const minDist = Math.max(20, Math.round(cfg.minRadiusPx * cfg.minDistFactor));

    cv.HoughCircles(
      enhanced,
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
      evaluateCandidate(cx, cy, r, 'hough');
    }

    // Prefer exact Hough rim over dilated contour when nearly concentric, and always prefer outer coin rim over inner ring
    rawCandidates.sort((a, b) => {
      const dist = Math.hypot(a.cx - b.cx, a.cy - b.cy);
      if (dist < Math.max(a.r, b.r) * 0.55) {
        const radiusDiffRatio = Math.abs(a.r - b.r) / Math.max(a.r, b.r);
        if (radiusDiffRatio < 0.16 && a.source !== b.source) {
          return a.source === 'hough' ? -1 : 1;
        }
        return b.r - a.r;
      }
      const scoreA = a.rimScore + Math.min(0.2, a.fgContrast / 200);
      const scoreB = b.rimScore + Math.min(0.2, b.fgContrast / 200);
      return scoreB - scoreA;
    });

    const accepted: CandidateCircle[] = [];
    for (const cand of rawCandidates) {
      const overlapsExisting = accepted.some((existing) => {
        const dist = Math.hypot(cand.cx - existing.cx, cand.cy - existing.cy);
        return dist < Math.max(existing.r, cand.r) * 0.95 || dist < (existing.r + cand.r) * 0.72;
      });
      if (!overlapsExisting) {
        accepted.push(cand);
      }
    }

    // Filter out tiny inner-coin noise (< 48% of max radius when >= 2 coins detected)
    const maxAcceptedR = accepted.reduce((m, c) => Math.max(m, c.r), 0);
    const sizeFiltered =
      accepted.length >= 2
        ? accepted.filter((c) => c.r >= maxAcceptedR * 0.48)
        : accepted;

    // Sort left-to-right, top-to-bottom (row-major) for predictable IDs
    sizeFiltered.sort((a, b) => {
      const rowDiff = Math.abs(a.cy - b.cy);
      if (rowDiff > Math.min(a.r, b.r) * 1.1) {
        return a.cy - b.cy;
      }
      return a.cx - b.cx;
    });

    // 3. Extract shape & colour features for each accepted coin
    const detections: RawCoinDetection[] = sizeFiltered.map((cand, index) => {
      const { cx, cy, r } = cand;

      let circularity = Math.round(Math.max(0.84, Math.min(0.985, 0.8 + cand.rimCoverage * 0.19)) * 1000) / 1000;
      let aspectRatio = 1.0;

      const pad = Math.round(r * 1.25);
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
          const bgRgb = sampleRingStats(colorBytes, width, height, cx, cy, r * 1.08, r * 1.25);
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
                const perimeter = cv.arcLength(cnt, true);
                if (perimeter > 0) {
                  const rawCirc = (4 * Math.PI * area) / (perimeter * perimeter);
                  if (rawCirc >= 0.72) {
                    circularity = Math.round(Math.min(0.999, rawCirc) * 1000) / 1000;
                  }
                }
                const rect = cv.boundingRect(cnt);
                if (rect.width > 0 && rect.height > 0) {
                  const ratio = Math.min(rect.width, rect.height) / Math.max(rect.width, rect.height);
                  aspectRatio = Math.round(ratio * 1000) / 1000;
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
      const ringRgb = sampleRingStats(colorBytes, width, height, cx, cy, r * 0.74, r * 0.92);

      const meanHsv = rgbToHsv(meanRgb);
      const coreHsv = rgbToHsv(coreRgb);
      const ringHsv = rgbToHsv(ringRgb);

      const satDiff = Math.abs(coreHsv.s - ringHsv.s);
      const rgbDiff = Math.hypot(coreRgb.r - ringRgb.r, coreRgb.g - ringRgb.g, coreRgb.b - ringRgb.b);
      const bimetallicDelta = Math.round((satDiff * 0.85 + rgbDiff * 0.12) * 10) / 10;

      return {
        id: index + 1,
        cx: Math.round(cx * 10) / 10,
        cy: Math.round(cy * 10) / 10,
        radiusPx: Math.round(r * 10) / 10,
        diameterPx: Math.round(r * 2 * 10) / 10,
        areaPx: Math.round(Math.PI * r * r),
        circularity,
        aspectRatio,
        meanRgb,
        meanHsv,
        coreHsv,
        ringHsv,
        bimetallicDelta,
      };
    });

    const tEnd = performance.now();

    return {
      imageWidth: width,
      imageHeight: height,
      originalDataUrl: `data:image/png;base64,${originalPng.toString('base64')}`,
      preprocessedDataUrl: `data:image/png;base64,${preprocessedPng.toString('base64')}`,
      edgesDataUrl: `data:image/png;base64,${edgesPng.toString('base64')}`,
      detections,
      preprocessMs: Math.round(tPre - t0),
      detectMs: Math.round(tEnd - tDetStart),
    };
  } finally {
    srcRgba?.delete();
    gray?.delete();
    denoised?.delete();
    enhanced?.delete();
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
