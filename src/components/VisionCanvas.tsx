import { Camera, CameraOff, Eye, EyeOff, ScanLine, Video } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AnalysisResult, ClassifiedCoin } from '../lib/types';
import type { SourceMode } from './ControlRail';

export type StageView = 'annotated' | 'preprocessed' | 'edges';

interface VisionCanvasProps {
  sourceMode: SourceMode;
  previewImageUrl: string | null;
  analysis: AnalysisResult | null;
  selectedCoinId: number | null;
  onSelectCoin: (id: number | null) => void;
  onWebcamCapture: (dataUrl: string) => void;
  isAnalyzing: boolean;
  error: string | null;
}

const FINISH_ACCENTS: Record<string, string> = {
  silver: '#0f766e',
  copper: '#b45309',
  brass: '#a16207',
  bimetallic: '#1d4ed8',
};

export function VisionCanvas({
  sourceMode,
  previewImageUrl,
  analysis,
  selectedCoinId,
  onSelectCoin,
  onWebcamCapture,
  isAnalyzing,
  error,
}: VisionCanvasProps) {
  const [stageView, setStageView] = useState<StageView>('annotated');
  const [showOverlay, setShowOverlay] = useState(true);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (sourceMode !== 'webcam') {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [sourceMode]);

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Webcam API is unavailable in this browser context. Use image upload or sample trays.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Camera access denied.';
      setCameraError(`Unable to access webcam: ${msg}`);
      setCameraActive(false);
    }
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/png');
    stopCamera();
    onWebcamCapture(dataUrl);
  };

  const activeImageSrc = (() => {
    if (!analysis) return previewImageUrl;
    if (stageView === 'preprocessed') return analysis.preprocessedDataUrl;
    if (stageView === 'edges') return analysis.edgesDataUrl;
    return analysis.originalDataUrl;
  })();

  const selectedCoin: ClassifiedCoin | null =
    analysis && selectedCoinId !== null
      ? analysis.coins.find((c) => c.id === selectedCoinId) ?? null
      : null;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            OpenCV Inspection Stage
          </h2>
          <p className="text-xs text-slate-500">
            {analysis
              ? `${analysis.imageWidth}×${analysis.imageHeight} px · Scale ${analysis.pxPerMm} px/mm (${analysis.calibrationMode}) · ${analysis.pipelineTimingMs.total} ms`
              : 'Select a sample tray, upload a coin photograph, or capture from webcam.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Pipeline stage view"
            className="flex items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            {(
              [
                { id: 'annotated', label: 'Annotated' },
                { id: 'preprocessed', label: 'Denoised' },
                { id: 'edges', label: 'Edge Map' },
              ] as Array<{ id: StageView; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={stageView === tab.id}
                disabled={!analysis}
                onClick={() => setStageView(tab.id)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 ${
                  stageView === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowOverlay((v) => !v)}
            disabled={!analysis}
            aria-pressed={showOverlay}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            {showOverlay ? (
              <Eye className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            ) : (
              <EyeOff className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            )}
            <span>Overlays</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
        >
          {error}
        </div>
      )}

      {sourceMode === 'webcam' && (cameraActive || !analysis) && (
        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-950 p-3">
          {cameraActive ? (
            <div className="space-y-3">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-black">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-300">
                  Align camera perpendicular to coins with even lighting before capturing.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    <CameraOff className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Stop</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCaptureFrame}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-500"
                  >
                    <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Capture &amp; Analyze</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 px-4 py-8 text-center">
              <Video className="h-8 w-8 text-slate-400" aria-hidden="true" />
              <div className="max-w-md space-y-1">
                <p className="text-sm font-medium text-white">Live Webcam Acquisition</p>
                <p className="text-xs text-slate-400">
                  Start your device camera to capture a coin tray frame directly into the OpenCV
                  preprocessing and detection pipeline.
                </p>
              </div>
              {cameraError && (
                <p role="alert" className="max-w-md rounded bg-red-950/70 px-3 py-2 text-xs text-red-200">
                  {cameraError}
                </p>
              )}
              <button
                type="button"
                onClick={startCamera}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-500"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>Start Webcam</span>
              </button>
            </div>
          )}
        </div>
      )}

      {!(sourceMode === 'webcam' && cameraActive) && activeImageSrc && (
        <div className="relative mt-3 flex justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-950">
          <div className="relative inline-block max-w-full">
            <img
              src={activeImageSrc}
              alt="Coin inspection frame"
              referrerPolicy="no-referrer"
              className="block max-h-[440px] w-auto max-w-full select-none"
            />

            {analysis && showOverlay && (
              <svg
                data-testid="coin-overlay-svg"
                viewBox={`0 0 ${analysis.imageWidth} ${analysis.imageHeight}`}
                className="absolute inset-0 h-full w-full"
                aria-label="Detected coin annotations"
              >
                {analysis.coins.map((coin) => {
                  const isSelected = coin.id === selectedCoinId;
                  const strokeColor = isSelected
                    ? '#14b8a6'
                    : FINISH_ACCENTS[coin.colorFamily] ?? '#0f766e';

                  return (
                    <g
                      key={coin.id}
                      onClick={() => onSelectCoin(isSelected ? null : coin.id)}
                      className="cursor-pointer"
                      role="button"
                      tabIndex={0}
                      aria-label={`Inspect coin ${coin.id}: ${coin.label}`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectCoin(isSelected ? null : coin.id);
                        }
                      }}
                    >
                      <circle
                        cx={coin.cx}
                        cy={coin.cy}
                        r={coin.radiusPx}
                        fill={isSelected ? 'rgba(20, 184, 166, 0.16)' : 'rgba(15, 23, 42, 0.06)'}
                        stroke={strokeColor}
                        strokeWidth={isSelected ? 4 : 2.5}
                      />
                      <circle cx={coin.cx} cy={coin.cy} r={3} fill="#ffffff" stroke={strokeColor} strokeWidth={1.5} />

                      {/* Crisp readable label tag */}
                      <rect
                        x={coin.cx - 34}
                        y={Math.max(4, coin.cy - coin.radiusPx - 26)}
                        width={68}
                        height={21}
                        rx={4}
                        fill={isSelected ? '#0f766e' : 'rgba(15, 23, 42, 0.88)'}
                      />
                      <text
                        x={coin.cx}
                        y={Math.max(18, coin.cy - coin.radiusPx - 12)}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="12"
                        fontWeight="600"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        #{coin.id} {coin.shortLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}

            {isAnalyzing && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/65 backdrop-blur-[2px]">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-teal-400 border-t-transparent" />
                <p className="mt-3 text-xs font-medium text-white">
                  Removing noise, extracting OpenCV features, and calculating Python totals...
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {!(sourceMode === 'webcam' && cameraActive) && !activeImageSrc && sourceMode !== 'webcam' && (
        <div className="mt-3 flex min-h-[320px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center">
          <p className="text-sm font-medium text-slate-700">No frame loaded</p>
          <p className="mt-1 text-xs text-slate-500">
            Select a sample coin tray or upload a photograph to begin inspection.
          </p>
        </div>
      )}

      {selectedCoin && (
        <div
          data-testid="selected-coin-inspector"
          className="mt-3 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-teal-200 bg-teal-50/50 px-3.5 py-2.5 text-xs"
        >
          <div className="flex items-center gap-3">
            <span
              className="h-5 w-5 rounded border border-slate-300"
              style={{ backgroundColor: selectedCoin.hexColor }}
              aria-hidden="true"
            />
            <div>
              <span className="font-semibold text-slate-900">
                Coin #{selectedCoin.id}: {selectedCoin.label}
              </span>
              <span className="ml-2 text-slate-500">
                Finish: {selectedCoin.colorFamily} · Confidence{' '}
                {Math.round(selectedCoin.confidence * 100)}%
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums text-slate-700">
            <span>
              Size: {selectedCoin.diameterPx}px ({selectedCoin.estimatedDiameterMm}mm)
            </span>
            <span>Circularity: {selectedCoin.circularity}</span>
            <span>
              HSV: {selectedCoin.meanHsv.h}° / {selectedCoin.meanHsv.s}% / {selectedCoin.meanHsv.v}%
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
