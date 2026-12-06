import 'dotenv/config';
import express from 'express';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { runPythonInrCalculation } from './backend/pythonInrRunner';
import { classifyInrCoins } from './src/lib/inrClassifier';
import { HUNDI_SAMPLE_TRAYS, INR_SPECS } from './src/lib/inrSpecs';
import type {
  AnalyzeCoinsResponse,
  DetectedInrCoin,
  HundiAnalysisConfig,
  QualityWarning,
} from './src/lib/hundiTypes';

function resolvePort(): number {
  const portArgIdx = process.argv.indexOf('--port');
  if (portArgIdx !== -1 && process.argv[portArgIdx + 1]) {
    const parsed = Number(process.argv[portArgIdx + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return Number(process.env.PORT) || 3000;
}

const PORT = resolvePort();

const DEFAULT_CONFIG: HundiAnalysisConfig = {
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

function decodeDataUrlToBuffer(dataUrl: string): Buffer {
  const match = dataUrl.match(/^data:image\/[a-zA-Z0-9+.-]+;base64,(.+)$/);
  if (match) {
    return Buffer.from(match[1], 'base64');
  }
  return Buffer.from(dataUrl, 'base64');
}

async function resolveHundiImageBuffer(body: {
  imageDataUrl?: string;
  sampleKey?: string;
}): Promise<Buffer> {
  if (body.imageDataUrl && typeof body.imageDataUrl === 'string') {
    const buf = decodeDataUrlToBuffer(body.imageDataUrl);
    if (buf.length < 32) {
      throw new Error('Uploaded image payload is empty or invalid.');
    }
    return buf;
  }

  const key = body.sampleKey || HUNDI_SAMPLE_TRAYS[0].id;
  const matched = HUNDI_SAMPLE_TRAYS.find((t) => t.id === key) ?? HUNDI_SAMPLE_TRAYS[0];
  const relPath = matched.imagePath.replace(/^\//, '');
  const absPath = path.resolve(process.cwd(), relPath);
  return fs.readFile(absPath);
}

async function buildMockFallbackResponse(
  imageBuffer: Buffer,
  cfg: HundiAnalysisConfig,
  tStart: number
): Promise<AnalyzeCoinsResponse> {
  const { default: sharp } = await import('sharp');
  const { data: pngBuf, info } = await sharp(imageBuffer)
    .rotate()
    .resize({ width: 960, height: 720, fit: 'inside', withoutEnlargement: true })
    .png()
    .toBuffer({ resolveWithObject: true });

  const grayPng = await sharp(pngBuf).grayscale().blur(1.2).png().toBuffer();
  const edgesPng = await sharp(pngBuf)
    .grayscale()
    .convolve({ width: 3, height: 3, kernel: [-1, -1, -1, -1, 8, -1, -1, -1, -1] })
    .png()
    .toBuffer();

  const w = info.width;
  const h = info.height;
  const pxPerMm = 6.4;

  const mockSpecs: Array<{
    denomination: '20' | '10' | '5' | '2' | '1' | '0.50';
    cxPct: number;
    cyPct: number;
    era: DetectedInrCoin['series_era'];
    conf: number;
    tarnish: number;
    dodec: boolean;
  }> = [
    { denomination: '20', cxPct: 0.24, cyPct: 0.28, era: '2019–Present Grain Motif Series', conf: 0.94, tarnish: 0.08, dodec: true },
    { denomination: '10', cxPct: 0.50, cyPct: 0.28, era: '2011–2018 Rupee Symbol Series', conf: 0.92, tarnish: 0.14, dodec: false },
    { denomination: '10', cxPct: 0.76, cyPct: 0.28, era: '2007–2011 Hasta Mudra Series', conf: 0.74, tarnish: 0.56, dodec: false },
    { denomination: '5', cxPct: 0.24, cyPct: 0.68, era: '2011–2018 Rupee Symbol Series', conf: 0.89, tarnish: 0.19, dodec: false },
    { denomination: '2', cxPct: 0.50, cyPct: 0.68, era: 'Early 2000s & Legacy Series', conf: 0.71, tarnish: 0.62, dodec: false },
    { denomination: '1', cxPct: 0.72, cyPct: 0.68, era: '2019–Present Grain Motif Series', conf: 0.86, tarnish: 0.15, dodec: false },
    { denomination: '0.50', cxPct: 0.88, cyPct: 0.68, era: 'Early 2000s & Legacy Series', conf: 0.77, tarnish: 0.48, dodec: false },
  ];

  const coins: DetectedInrCoin[] = mockSpecs.map((m, idx) => {
    const spec = INR_SPECS[m.denomination];
    const diamPx = Math.round(spec.nominalDiameterMm * pxPerMm * 10) / 10;
    const radiusPx = Math.round((diamPx / 2) * 10) / 10;
    const cx = Math.round(w * m.cxPct);
    const cy = Math.round(h * m.cyPct);
    return {
      id: idx + 1,
      bbox: [Math.round(cx - radiusPx), Math.round(cy - radiusPx), Math.round(diamPx), Math.round(diamPx)],
      cx,
      cy,
      radiusPx,
      diameterPx: diamPx,
      areaPx: Math.round(Math.PI * radiusPx * radiusPx),
      circularity: m.dodec ? 0.89 : 0.96,
      radialHarmonic12: m.dodec ? 0.0058 : 0.0008,
      isDodecagonal: m.dodec,
      tarnishIndex: m.tarnish,
      meanRgb: { r: 178, g: 162, b: 124 },
      meanHsv: { h: 42, s: spec.finish === 'brass' ? 38 : 12, v: 70 },
      coreHsv: { h: 40, s: 12, v: 72 },
      ringHsv: { h: 42, s: spec.finish === 'bimetallic' ? 42 : 12, v: 68 },
      bimetallicDelta: spec.finish === 'bimetallic' ? 28 : 3,
      denomination: m.denomination,
      denominationValue: spec.value,
      label: spec.label,
      shortLabel: spec.shortLabel,
      series_era: m.era,
      colorFamily: spec.finish,
      estimatedDiameterMm: spec.nominalDiameterMm,
      confidence: m.conf,
      hexColor: spec.strokeHex,
      reviewStatus: m.conf < cfg.confidenceThreshold ? 'needs_review' : 'auto_verified',
    };
  });

  const summary = await runPythonInrCalculation(coins, cfg.confidenceThreshold);
  const warnings: QualityWarning[] = [
    {
      code: 'TARNISHED_COINS',
      severity: 'info',
      message: 'Mock/Fallback detector active (simulated multi-era weights fallback for UI verification).',
    },
  ];

  return {
    imageWidth: w,
    imageHeight: h,
    pxPerMm,
    mode: 'mock_fallback',
    originalDataUrl: `data:image/png;base64,${pngBuf.toString('base64')}`,
    preprocessedDataUrl: `data:image/png;base64,${grayPng.toString('base64')}`,
    edgesDataUrl: `data:image/png;base64,${edgesPng.toString('base64')}`,
    coins,
    summary,
    quality: {
      blurScore: 210,
      meanBrightness: 138,
      glareRatio: 0.01,
      warnings,
    },
    warnings,
    pipelineTimingMs: {
      preprocess: 18,
      detect: 14,
      classify: 4,
      pythonCalc: 12,
      total: Math.round(performance.now() - tStart),
    },
  };
}

async function createApp() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'hundivision-inr-backend' });
  });

  app.post('/api/analyze-coins', async (req, res) => {
    const tTotalStart = performance.now();
    try {
      const cfg: HundiAnalysisConfig = {
        ...DEFAULT_CONFIG,
        ...(req.body?.config ?? {}),
      };

      const imageBuffer = await resolveHundiImageBuffer({
        imageDataUrl: req.body?.imageDataUrl,
        sampleKey: req.body?.sampleKey,
      });

      if (cfg.useMockFallback) {
        const mockPayload = await buildMockFallbackResponse(imageBuffer, cfg, tTotalStart);
        res.json(mockPayload);
        return;
      }

      // Lazy-load OpenCV WASM + Sharp pipeline so HTTP server binds port 3000 immediately on boot
      const { runHundiOpenCvPipeline } = await import('./backend/hundiProcessor');
      const cvResult = await runHundiOpenCvPipeline(imageBuffer, cfg);

      const tClassifyStart = performance.now();
      const { coins, pxPerMm } = classifyInrCoins(cvResult.detections, cfg.confidenceThreshold);
      const classifyMs = Math.round(performance.now() - tClassifyStart);

      const tPyStart = performance.now();
      const summary = await runPythonInrCalculation(coins, cfg.confidenceThreshold);
      const pythonCalcMs = Math.round(performance.now() - tPyStart);

      const responsePayload: AnalyzeCoinsResponse = {
        imageWidth: cvResult.imageWidth,
        imageHeight: cvResult.imageHeight,
        pxPerMm,
        mode: 'opencv_python',
        originalDataUrl: cvResult.originalDataUrl,
        preprocessedDataUrl: cvResult.preprocessedDataUrl,
        edgesDataUrl: cvResult.edgesDataUrl,
        coins,
        summary,
        quality: cvResult.quality,
        warnings: cvResult.quality.warnings,
        pipelineTimingMs: {
          preprocess: cvResult.preprocessMs,
          detect: cvResult.detectMs,
          classify: classifyMs,
          pythonCalc: pythonCalcMs,
          total: Math.round(performance.now() - tTotalStart),
        },
      };

      res.json(responsePayload);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Coin analysis failed.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/recalculate-coins', async (req, res) => {
    try {
      const coins: DetectedInrCoin[] = Array.isArray(req.body?.coins) ? req.body.coins : [];
      const threshold =
        typeof req.body?.confidenceThreshold === 'number' ? req.body.confidenceThreshold : 0.8;
      const summary = await runPythonInrCalculation(coins, threshold);
      res.json({ summary });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Recalculation failed.';
      res.status(400).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    // Initialize Vite asynchronously while HTTP server starts listening immediately
    const vitePromise = import('vite').then(({ createServer: createViteServer }) =>
      createViteServer({
        server: {
          middlewareMode: true,
          hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        },
        appType: 'spa',
      })
    );

    app.use(async (req, res, next) => {
      try {
        const vite = await vitePromise;
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`HundiVision INR server running at http://localhost:${PORT}`);
  });
}

createApp();
