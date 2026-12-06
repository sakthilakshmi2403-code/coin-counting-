import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Frame,
  Info,
  Maximize2,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { HUNDI_SAMPLE_TRAYS, INR_DENOMINATIONS, INR_SPECS } from '../lib/inrSpecs';
import type {
  AnalyzeCoinsResponse,
  DetectedInrCoin,
  HundiAnalysisConfig,
  InrDenomination,
  NoiseFilterMode,
} from '../lib/hundiTypes';

type CanvasStage = 'annotated' | 'preprocessed' | 'edges';

interface HundiCanvasPanelProps {
  analysis: AnalyzeCoinsResponse | null;
  coins: DetectedInrCoin[];
  isLoading: boolean;
  errorMsg: string | null;
  activeSampleId: string | null;
  selectedCoinId: number | null;
  highlightedDenomination: InrDenomination | null;
  config: HundiAnalysisConfig;
  onSelectSample: (sampleId: string) => void;
  onUploadDataUrl: (dataUrl: string, sourceName: string) => void;
  onSelectCoin: (coinId: number | null) => void;
  onReassignCoin: (coinId: number, denom: InrDenomination) => void;
  onConfirmCoin: (coinId: number) => void;
  onRemoveCoin: (coinId: number) => void;
  onUpdateConfig: (partial: Partial<HundiAnalysisConfig>) => void;
  onRerunAnalysis: () => void;
}

export function HundiCanvasPanel({
  analysis,
  coins,
  isLoading,
  errorMsg,
  activeSampleId,
  selectedCoinId,
  highlightedDenomination,
  config,
  onSelectSample,
  onUploadDataUrl,
  onSelectCoin,
  onReassignCoin,
  onConfirmCoin,
  onRemoveCoin,
  onUpdateConfig,
  onRerunAnalysis,
}: HundiCanvasPanelProps) {
  const [stage, setStage] = useState<CanvasStage>('annotated');
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDraggingPan, setIsDraggingPan] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [showPipelineControls, setShowPipelineControls] = useState(false);

  // Camera state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [showFramingGuide, setShowFramingGuide] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const panStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);

  const selectedCoin = coins.find((c) => c.id === selectedCoinId) ?? null;

  // Reset pan/zoom when new analysis image arrives
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [analysis?.originalDataUrl]);

  // Stop webcam on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const readFileAsDataUrl = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUploadDataUrl(reader.result, file.name || 'Uploaded Tray');
      }
    };
    reader.readAsDataURL(file);
  };

  // Global clipboard paste support (Ctrl+V / Cmd+V)
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            readFileAsDataUrl(blob);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  });

  const startCamera = async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 960 } },
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : 'Unable to access camera. Check browser permissions.'
      );
      setCameraOpen(true);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
    setCameraError(null);
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    stopCamera();
    onUploadDataUrl(dataUrl, `Webcam Tray ${new Date().toLocaleTimeString()}`);
  };

  const activeImageSrc =
    stage === 'preprocessed'
      ? analysis?.preprocessedDataUrl
      : stage === 'edges'
        ? analysis?.edgesDataUrl
        : analysis?.originalDataUrl;

  const stepSelectedCoin = (dir: -1 | 1) => {
    if (coins.length === 0) return;
    if (selectedCoinId === null) {
      onSelectCoin(coins[0].id);
      return;
    }
    const idx = coins.findIndex((c) => c.id === selectedCoinId);
    const nextIdx = (idx + dir + coins.length) % coins.length;
    onSelectCoin(coins[nextIdx].id);
  };

  return (
    <section className="flex flex-col gap-3">
      {/* Top Tray Source & Action Bar */}
      <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {HUNDI_SAMPLE_TRAYS.map((sample) => {
            const active = activeSampleId === sample.id;
            return (
              <button
                key={sample.id}
                type="button"
                onClick={() => {
                  stopCamera();
                  onSelectSample(sample.id);
                }}
                title={sample.subtitle}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'bg-stone-900 dark:bg-teal-600 text-white border-stone-900 dark:border-teal-600'
                    : 'bg-stone-50 dark:bg-slate-800 text-stone-700 dark:text-slate-300 border-stone-200 dark:border-slate-700 hover:bg-stone-100 dark:hover:bg-slate-700'
                }`}
              >
                {sample.title.replace(' Tray', '')}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) readFileAsDataUrl(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 text-stone-800 dark:text-slate-200 text-xs font-medium transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Tray</span>
          </button>

          <button
            type="button"
            onClick={cameraOpen ? stopCamera : startCamera}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
              cameraOpen
                ? 'bg-amber-600 border-amber-600 text-white'
                : 'border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 text-stone-800 dark:text-slate-200'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{cameraOpen ? 'Close Camera' : 'Live Camera'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPipelineControls((prev) => !prev)}
            aria-expanded={showPipelineControls}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
              showPipelineControls
                ? 'bg-stone-200 dark:bg-slate-700 border-stone-300 dark:border-slate-600 text-stone-900 dark:text-white'
                : 'border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-700'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Pipeline</span>
          </button>
        </div>
      </div>

      {/* Collapsible Vision Pipeline Controls */}
      {showPipelineControls && (
        <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-medium text-stone-700 dark:text-slate-300 mb-1">
              Denoise Filter
            </label>
            <select
              value={config.filterType}
              onChange={(e) => onUpdateConfig({ filterType: e.target.value as NoiseFilterMode })}
              className="w-full rounded-md border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-1.5 text-stone-900 dark:text-slate-100"
            >
              <option value="gaussian">Gaussian Blur (Balanced)</option>
              <option value="bilateral">Bilateral (Rim-Preserving)</option>
              <option value="median">Median (Salt-Pepper Noise)</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-stone-700 dark:text-slate-300 mb-1">
              NMS IoU Cutoff ({config.nmsIouThreshold.toFixed(2)})
            </label>
            <input
              type="range"
              min={0.25}
              max={0.7}
              step={0.05}
              value={config.nmsIouThreshold}
              onChange={(e) => onUpdateConfig({ nmsIouThreshold: Number(e.target.value) })}
              className="w-full accent-teal-600 mt-1.5"
            />
          </div>

          <div className="flex flex-col justify-center">
            <label className="flex items-center gap-2 font-medium text-stone-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={config.useMockFallback}
                onChange={(e) => onUpdateConfig({ useMockFallback: e.target.checked })}
                className="rounded accent-teal-600"
              />
              <span>Mock / Fallback Mode</span>
            </label>
            <span className="text-[11px] text-stone-500 dark:text-slate-400 mt-0.5">
              Simulate weights fallback for UI tests
            </span>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={onRerunAnalysis}
              disabled={isLoading}
              className="w-full px-3 py-1.5 rounded-md bg-stone-900 dark:bg-teal-600 hover:bg-stone-800 dark:hover:bg-teal-500 text-white font-medium disabled:opacity-50 cursor-pointer"
            >
              {isLoading ? 'Processing…' : 'Re-run Pipeline'}
            </button>
          </div>
        </div>
      )}

      {/* Image Quality Warnings Strip */}
      {analysis && analysis.warnings.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {analysis.warnings.map((w, idx) => (
            <div
              key={`${w.code}-${idx}`}
              className={`rounded-lg border px-3 py-2 flex items-center gap-2 text-xs ${
                w.severity === 'warning'
                  ? 'border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                  : 'border-stone-200 dark:border-slate-700 bg-stone-100/80 dark:bg-slate-800/80 text-stone-700 dark:text-slate-300'
              }`}
            >
              {w.severity === 'warning' ? (
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              ) : (
                <Info className="w-4 h-4 shrink-0 text-teal-600 dark:text-teal-400" />
              )}
              <span>{w.message}</span>
            </div>
          ))}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-800 dark:text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Main Visual Inspector Frame */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file && file.type.startsWith('image/')) {
            readFileAsDataUrl(file);
          }
        }}
        className={`rounded-xl border transition-colors bg-white dark:bg-slate-900 overflow-hidden ${
          isDragOver
            ? 'border-teal-500 ring-2 ring-teal-500/30'
            : 'border-stone-200 dark:border-slate-800'
        }`}
      >
        {/* Sub-Toolbar: Stage View + Zoom Controls */}
        <div className="px-3 py-2 border-b border-stone-200 dark:border-slate-800 bg-stone-50/80 dark:bg-slate-950/50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'annotated', label: 'Annotated' },
                { id: 'preprocessed', label: 'Denoised' },
                { id: 'edges', label: 'Edge Map' },
              ] as Array<{ id: CanvasStage; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStage(tab.id)}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                  stage === tab.id
                    ? 'bg-white dark:bg-slate-800 text-stone-900 dark:text-slate-100 border border-stone-200 dark:border-slate-700'
                    : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-xs text-stone-600 dark:text-slate-400">
            <span className="hidden md:inline mr-2 text-[11px]">
              Drop tray photo or paste (Ctrl+V)
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, Math.round((z - 0.25) * 100) / 100))}
              aria-label="Zoom out"
              className="p-1 rounded border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono tabular-nums w-11 text-center text-[11px] font-medium text-stone-800 dark:text-slate-200">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, Math.round((z + 0.25) * 100) / 100))}
              aria-label="Zoom in"
              className="p-1 rounded border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              aria-label="Reset zoom and pan"
              className="p-1 rounded border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Live Camera View OR Zoomable SVG/Image Tray Canvas */}
        {cameraOpen ? (
          <div className="relative bg-stone-950 aspect-4/3 max-h-[540px] w-full flex items-center justify-center overflow-hidden">
            {cameraError ? (
              <div className="p-6 text-center text-sm text-amber-200 max-w-md">
                <p className="font-medium mb-2">Camera Unavailable</p>
                <p className="text-xs text-slate-300 mb-4">{cameraError}</p>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="px-3 py-1.5 rounded-md bg-slate-800 text-white text-xs cursor-pointer"
                >
                  Return to Tray Inspector
                </button>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-contain"
                />
                {showFramingGuide && (
                  <div className="pointer-events-none absolute inset-6 border-2 border-dashed border-amber-300/80 rounded-lg flex items-end justify-between p-2">
                    <span className="bg-stone-950/75 text-amber-200 text-[11px] font-mono px-2 py-0.5 rounded">
                      Align coin tray inside guide · Avoid overhead glare
                    </span>
                  </div>
                )}
                <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowFramingGuide((g) => !g)}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-stone-900/85 text-white text-xs border border-white/15 cursor-pointer"
                  >
                    <Frame className="w-3.5 h-3.5" />
                    <span>{showFramingGuide ? 'Hide Guide' : 'Show Tray Guide'}</span>
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="px-3 py-1.5 rounded-md bg-stone-800 text-white text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={captureFromCamera}
                      className="px-4 py-1.5 rounded-md bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      Capture &amp; Count Tray
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        ) : (
          <div
            onWheel={(e) => {
              if (!analysis) return;
              if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                const delta = e.deltaY < 0 ? 0.15 : -0.15;
                setZoom((z) => Math.min(3, Math.max(0.75, Math.round((z + delta) * 100) / 100)));
              }
            }}
            onMouseDown={(e) => {
              if (zoom <= 1) return;
              setIsDraggingPan(true);
              panStartRef.current = {
                x: e.clientX,
                y: e.clientY,
                origX: pan.x,
                origY: pan.y,
              };
            }}
            onMouseMove={(e) => {
              if (!isDraggingPan || !panStartRef.current) return;
              setPan({
                x: panStartRef.current.origX + (e.clientX - panStartRef.current.x),
                y: panStartRef.current.origY + (e.clientY - panStartRef.current.y),
              });
            }}
            onMouseUp={() => {
              setIsDraggingPan(false);
              panStartRef.current = null;
            }}
            onMouseLeave={() => {
              setIsDraggingPan(false);
              panStartRef.current = null;
            }}
            className={`relative bg-stone-100 dark:bg-slate-950 flex items-center justify-center overflow-hidden min-h-[340px] max-h-[560px] select-none ${
              zoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''
            }`}
          >
            {isLoading && (
              <div className="absolute inset-0 z-20 bg-white/75 dark:bg-slate-950/75 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2">
                <div className="w-7 h-7 rounded-full border-2 border-teal-600 border-t-transparent animate-spin" />
                <span className="text-xs font-medium text-stone-800 dark:text-slate-200">
                  Running noise filter, OpenCV rim detection &amp; Python INR audit…
                </span>
              </div>
            )}

            {analysis && activeImageSrc ? (
              <div
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                  transformOrigin: 'center center',
                }}
                className="relative transition-transform duration-75 ease-out max-w-full"
              >
                <img
                  src={activeImageSrc}
                  alt="Temple Hundi coin tray inspection"
                  draggable={false}
                  className="block max-h-[540px] w-auto h-auto object-contain"
                />

                {stage === 'annotated' && (
                  <svg
                    viewBox={`0 0 ${analysis.imageWidth} ${analysis.imageHeight}`}
                    className="absolute inset-0 w-full h-full"
                  >
                    {coins.map((coin) => {
                      const [bx, by, bw, bh] = coin.bbox;
                      const spec = INR_SPECS[coin.denomination];
                      const isSelected = coin.id === selectedCoinId;
                      const isNeedsReview = coin.reviewStatus === 'needs_review';
                      const isDimmed =
                        highlightedDenomination !== null &&
                        highlightedDenomination !== coin.denomination &&
                        !isSelected;

                      const strokeColor = isNeedsReview ? '#f59e0b' : spec.strokeHex;
                      const labelText = `${spec.shortLabel} ${Math.round(coin.confidence * 100)}%`;
                      const labelW = Math.max(68, labelText.length * 8.2 + 12);
                      const labelY = by > 28 ? by - 24 : by + 4;

                      return (
                        <g
                          key={coin.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectCoin(isSelected ? null : coin.id);
                          }}
                          style={{ opacity: isDimmed ? 0.28 : 1 }}
                          className="cursor-pointer transition-opacity duration-150"
                        >
                          {/* Transparent hit area */}
                          <rect
                            x={bx}
                            y={by}
                            width={bw}
                            height={bh}
                            rx={6}
                            fill={isSelected ? `${strokeColor}22` : 'transparent'}
                            stroke={strokeColor}
                            strokeWidth={isSelected ? 4 : isNeedsReview ? 3 : 2.25}
                            strokeDasharray={isNeedsReview && !isSelected ? '7 4' : undefined}
                          />

                          {/* Compact top label tag */}
                          <rect
                            x={bx}
                            y={labelY}
                            width={labelW}
                            height={21}
                            rx={4}
                            fill={isSelected ? '#111827' : strokeColor}
                          />
                          <text
                            x={bx + 6}
                            y={labelY + 14.5}
                            fill="#ffffff"
                            fontSize="12"
                            fontWeight="600"
                            fontFamily="IBM Plex Mono, monospace"
                          >
                            {labelText}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                )}
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-stone-500 dark:text-slate-400">
                Drop a Hundi coin tray photo here, paste from clipboard, or select a sample tray above.
              </div>
            )}
          </div>
        )}

        {/* Docked Selected Coin Quick-Correction Bar */}
        <div className="border-t border-stone-200 dark:border-slate-800 px-3 py-2.5 bg-stone-50/90 dark:bg-slate-950/60">
          {selectedCoin ? (
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => stepSelectedCoin(-1)}
                    aria-label="Previous coin"
                    className="p-1 rounded border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono font-semibold text-stone-900 dark:text-slate-100 px-1">
                    Coin #{selectedCoin.id}
                  </span>
                  <button
                    type="button"
                    onClick={() => stepSelectedCoin(1)}
                    aria-label="Next coin"
                    className="p-1 rounded border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <span className="text-stone-400 dark:text-slate-600">·</span>
                <span className="font-medium text-stone-800 dark:text-slate-200">
                  {selectedCoin.series_era}
                </span>
                <span className="text-stone-400 dark:text-slate-600">·</span>
                <span className="font-mono tabular-nums text-stone-600 dark:text-slate-400">
                  {selectedCoin.estimatedDiameterMm}mm · {Math.round(selectedCoin.confidence * 100)}%
                  {selectedCoin.isDodecagonal ? ' · 12-edged' : ''}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {INR_DENOMINATIONS.map((denom, i) => {
                  const spec = INR_SPECS[denom];
                  const active = selectedCoin.denomination === denom;
                  return (
                    <button
                      key={denom}
                      type="button"
                      onClick={() => onReassignCoin(selectedCoin.id, denom)}
                      title={`Assign ${spec.label} (Shortcut ${i + 1})`}
                      className={`px-2 py-1 rounded text-xs font-mono font-semibold border transition-colors cursor-pointer ${
                        active
                          ? `${spec.badgeBgClass} ${spec.badgeTextClass} border-transparent`
                          : 'bg-white dark:bg-slate-800 border-stone-200 dark:border-slate-700 text-stone-800 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      {spec.shortLabel}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => onConfirmCoin(selectedCoin.id)}
                  title="Confirm classification (Enter)"
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-teal-700 hover:bg-teal-600 text-white text-xs font-medium cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Confirm</span>
                </button>

                <button
                  type="button"
                  onClick={() => onRemoveCoin(selectedCoin.id)}
                  title="Remove false positive (Delete)"
                  className="flex items-center gap-1 px-2 py-1 rounded border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900/50 text-xs font-medium cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Remove</span>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectCoin(null)}
                  aria-label="Clear coin selection"
                  className="p-1 rounded text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-slate-400">
              <span>
                Click any detected coin to inspect or reassign. Shortcuts: <strong className="font-mono text-stone-700 dark:text-slate-300">1–6</strong> set denomination · <strong className="font-mono text-stone-700 dark:text-slate-300">Enter</strong> confirm · <strong className="font-mono text-stone-700 dark:text-slate-300">Del</strong> remove · <strong className="font-mono text-stone-700 dark:text-slate-300">[ / ]</strong> step
              </span>
              {analysis && (
                <span className="font-mono tabular-nums">
                  {analysis.imageWidth}×{analysis.imageHeight}px · Scale {analysis.pxPerMm} px/mm ·{' '}
                  {analysis.pipelineTimingMs.total}ms
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
