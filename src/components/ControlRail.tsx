import { Camera, ImageUp, RotateCcw, SlidersHorizontal } from 'lucide-react';
import type { ChangeEvent } from 'react';
import { COIN_SPECS, CURRENCY_META } from '../lib/coinSpecs';
import type { CurrencyCode, NoiseFilterType, PreprocessConfig } from '../lib/types';

export type SourceMode = 'sample' | 'upload' | 'webcam';

interface ControlRailProps {
  sourceMode: SourceMode;
  onSourceModeChange: (mode: SourceMode) => void;
  selectedSample: CurrencyCode;
  onSelectSample: (key: CurrencyCode) => void;
  onFileSelected: (file: File) => void;
  uploadedFileName: string | null;
  currency: CurrencyCode;
  onCurrencyChange: (currency: CurrencyCode) => void;
  config: PreprocessConfig;
  onConfigChange: (next: PreprocessConfig) => void;
  referenceCode: string;
  onReferenceCodeChange: (code: string) => void;
  onAnalyze: () => void;
  onResetDefaults: () => void;
  isAnalyzing: boolean;
  canAnalyze: boolean;
}

const CURRENCIES: CurrencyCode[] = ['USD', 'EUR', 'INR', 'GBP'];
const FILTER_OPTIONS: Array<{ id: NoiseFilterType; label: string }> = [
  { id: 'gaussian', label: 'Gaussian' },
  { id: 'median', label: 'Median' },
  { id: 'bilateral', label: 'Bilateral' },
];
const KERNEL_SIZES: Array<3 | 5 | 7 | 9> = [3, 5, 7, 9];

export function ControlRail({
  sourceMode,
  onSourceModeChange,
  selectedSample,
  onSelectSample,
  onFileSelected,
  uploadedFileName,
  currency,
  onCurrencyChange,
  config,
  onConfigChange,
  referenceCode,
  onReferenceCodeChange,
  onAnalyze,
  onResetDefaults,
  isAnalyzing,
  canAnalyze,
}: ControlRailProps) {
  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelected(file);
    }
  };

  const specs = COIN_SPECS[currency];

  return (
    <aside className="w-full shrink-0 space-y-5 lg:w-[310px]">
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="font-display text-sm font-semibold text-slate-900">1. Image Acquisition</h2>
        <p className="mt-1 text-xs text-slate-500">
          Acquire coins from sample trays, an uploaded photo, or a live webcam feed.
        </p>

        <div
          role="tablist"
          aria-label="Image source mode"
          className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={sourceMode === 'sample'}
            onClick={() => onSourceModeChange('sample')}
            className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              sourceMode === 'sample'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Samples
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sourceMode === 'upload'}
            onClick={() => onSourceModeChange('upload')}
            className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              sourceMode === 'upload'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Upload
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sourceMode === 'webcam'}
            onClick={() => onSourceModeChange('webcam')}
            className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              sourceMode === 'webcam'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Webcam
          </button>
        </div>

        {sourceMode === 'sample' && (
          <div className="mt-3 space-y-2">
            {(['USD', 'EUR', 'INR'] as CurrencyCode[]).map((key) => {
              const meta = CURRENCY_META[key];
              const isSelected = selectedSample === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onSelectSample(key)}
                  className={`flex w-full items-center gap-3 rounded-lg border p-2 text-left transition-colors ${
                    isSelected
                      ? 'border-teal-700 bg-teal-50/60 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <img
                    src={meta.sampleImage}
                    alt={meta.sampleTitle}
                    referrerPolicy="no-referrer"
                    className="h-11 w-14 shrink-0 rounded object-cover border border-slate-200"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-slate-900">
                      {meta.sampleTitle}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {meta.name} · {meta.symbol}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {sourceMode === 'upload' && (
          <div className="mt-3">
            <label
              htmlFor="coin-image-upload"
              className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center transition-colors hover:border-teal-700 hover:bg-teal-50/30"
            >
              <ImageUp className="h-6 w-6 text-slate-500" aria-hidden="true" />
              <span className="mt-2 text-xs font-semibold text-slate-800">
                Choose coin tray photo
              </span>
              <span className="mt-1 text-[11px] text-slate-500">
                Top-down PNG, JPG, or WebP without overlap
              </span>
              {uploadedFileName && (
                <span className="mt-2 max-w-full truncate font-mono text-[11px] text-teal-800">
                  {uploadedFileName}
                </span>
              )}
              <input
                id="coin-image-upload"
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>
        )}

        {sourceMode === 'webcam' && (
          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            <div className="flex items-center gap-2 font-semibold text-slate-800">
              <Camera className="h-4 w-4 text-teal-700" aria-hidden="true" />
              <span>Live Webcam Staging</span>
            </div>
            <p className="mt-1 leading-relaxed text-[11px] text-slate-500">
              Use the camera preview in the inspection viewport to grant camera access and snap a
              still frame for OpenCV processing.
            </p>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            2. Currency &amp; Scale
          </h2>
        </div>

        <div className="mt-3">
          <span className="block text-xs font-medium text-slate-600">Denomination Standard</span>
          <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1">
            {CURRENCIES.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onCurrencyChange(code)}
                className={`rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  currency === code
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {code}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3">
          <label htmlFor="reference-coin-select" className="block text-xs font-medium text-slate-600">
            Scale Calibration (Largest Coin)
          </label>
          <select
            id="reference-coin-select"
            value={referenceCode}
            onChange={(e) => onReferenceCodeChange(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-teal-700 focus:outline-none"
          >
            <option value="">Auto-Calibrate (Size + Colour Solver)</option>
            {specs.map((spec) => (
              <option key={spec.code} value={spec.code}>
                {spec.label} · {spec.diameterMm} mm
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 font-display text-sm font-semibold text-slate-900">
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span>3. Noise &amp; OpenCV Tuning</span>
          </h2>
          <button
            type="button"
            onClick={onResetDefaults}
            aria-label="Reset preprocessing and OpenCV parameters"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        <div className="mt-3 space-y-3.5">
          <div>
            <span className="block text-xs font-medium text-slate-600">Noise-Removal Filter</span>
            <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
              {FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onConfigChange({ ...config, filterType: opt.id })}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    config.filterType === opt.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-600">Smoothing Kernel</span>
            <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1">
              {KERNEL_SIZES.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => onConfigChange({ ...config, kernelSize: sz })}
                  className={`rounded-md py-1 font-mono text-xs font-medium transition-colors ${
                    config.kernelSize === sz
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {sz}×{sz}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="clahe-range" className="font-medium text-slate-600">
                Contrast Normalization (CLAHE)
              </label>
              <span className="font-mono tabular-nums text-slate-700">
                {config.claheClip.toFixed(1)}
              </span>
            </div>
            <input
              id="clahe-range"
              type="range"
              min={0}
              max={4}
              step={0.5}
              value={config.claheClip}
              onChange={(e) => onConfigChange({ ...config, claheClip: Number(e.target.value) })}
              className="mt-1.5 w-full accent-teal-700"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="hough-p2-range" className="font-medium text-slate-600">
                Circle Center Threshold
              </label>
              <span className="font-mono tabular-nums text-slate-700">{config.houghParam2}</span>
            </div>
            <input
              id="hough-p2-range"
              type="range"
              min={18}
              max={60}
              step={1}
              value={config.houghParam2}
              onChange={(e) => onConfigChange({ ...config, houghParam2: Number(e.target.value) })}
              className="mt-1.5 w-full accent-teal-700"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="hough-p1-range" className="font-medium text-slate-600">
                Canny Edge Threshold
              </label>
              <span className="font-mono tabular-nums text-slate-700">{config.houghParam1}</span>
            </div>
            <input
              id="hough-p1-range"
              type="range"
              min={60}
              max={180}
              step={5}
              value={config.houghParam1}
              onChange={(e) => onConfigChange({ ...config, houghParam1: Number(e.target.value) })}
              className="mt-1.5 w-full accent-teal-700"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="min-radius-input" className="block text-[11px] font-medium text-slate-600">
                Min Radius (px)
              </label>
              <input
                id="min-radius-input"
                type="number"
                min={12}
                max={100}
                value={config.minRadiusPx}
                onChange={(e) =>
                  onConfigChange({
                    ...config,
                    minRadiusPx: Math.max(12, Math.min(120, Number(e.target.value) || 24)),
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-800 focus:border-teal-700 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="max-radius-input" className="block text-[11px] font-medium text-slate-600">
                Max Radius (px)
              </label>
              <input
                id="max-radius-input"
                type="number"
                min={40}
                max={260}
                value={config.maxRadiusPx}
                onChange={(e) =>
                  onConfigChange({
                    ...config,
                    maxRadiusPx: Math.max(40, Math.min(260, Number(e.target.value) || 125)),
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-800 focus:border-teal-700 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onAnalyze}
          disabled={isAnalyzing || !canAnalyze}
          className="mt-4 w-full rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
        >
          {isAnalyzing ? 'Running OpenCV + Python Pipeline...' : 'Analyze Frame'}
        </button>
      </section>
    </aside>
  );
}
