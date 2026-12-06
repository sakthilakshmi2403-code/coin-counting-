import { COIN_SPECS, CURRENCY_META } from '../lib/coinSpecs';
import type { CurrencyCode } from '../lib/types';

const CURRENCY_ORDER: CurrencyCode[] = ['USD', 'EUR', 'INR', 'GBP'];

export function CalibrationGuideView() {
  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h1 className="font-display text-lg font-semibold text-slate-950">
          Pipeline Architecture &amp; Reference Specifications
        </h1>
        <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-600">
          Every scan executes a four-stage computer vision and monetary calculation workflow across
          Node/OpenCV and Python.
        </p>

        <div className="mt-4 grid gap-4 md:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="font-mono text-xs font-semibold text-teal-800">01. Acquisition</div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Receives a still frame from live device webcam, file upload, or calibrated sample
              trays, normalized to working analysis resolution.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="font-mono text-xs font-semibold text-teal-800">
              02. Noise Preprocessing
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Applies Gaussian, Median, or edge-preserving Bilateral filtering plus optional CLAHE
              normalization to suppress surface grain before edge extraction.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="font-mono text-xs font-semibold text-teal-800">
              03. OpenCV Extraction
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Combines Hough Circle detection, Canny edge contours, Sobel radial rim alignment,
              contour circularity, and core/ring HSV colour sampling.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="font-mono text-xs font-semibold text-teal-800">
              04. Python Valuation
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Invokes the Python Decimal arithmetic engine to sum total coin counts, denomination
              subtotals, value shares, and geometric statistics.
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        {CURRENCY_ORDER.map((code) => {
          const meta = CURRENCY_META[code];
          const specs = COIN_SPECS[code];
          return (
            <section key={code} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  {meta.name} ({code})
                </h2>
                <span className="font-mono text-xs text-slate-500">
                  Symbol {meta.symbol} · {specs.length} denominations
                </span>
              </div>

              <div className="mt-2 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                      <th className="py-2 pr-3">Denomination</th>
                      <th className="py-2 px-3 text-right">Diameter</th>
                      <th className="py-2 px-3">Metallic Finish</th>
                      <th className="py-2 pl-3 text-right">Unit Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {specs.map((s) => (
                      <tr key={s.code}>
                        <td className="py-2 pr-3 font-medium text-slate-900">{s.label}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                          {s.diameterMm.toFixed(2)} mm
                        </td>
                        <td className="py-2 px-3 capitalize text-slate-600">{s.colorFamily}</td>
                        <td className="py-2 pl-3 text-right font-mono tabular-nums text-slate-900">
                          {meta.symbol}
                          {s.unitValue.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
