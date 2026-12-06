import { BookmarkPlus, Check } from 'lucide-react';
import { useState } from 'react';
import type { AnalysisResult, ColorFamily } from '../lib/types';

interface AnalyticsDashboardProps {
  analysis: AnalysisResult | null;
  isAnalyzing: boolean;
  selectedCoinId: number | null;
  onSelectCoin: (id: number | null) => void;
  onSaveToLedger: () => void;
  isSavedToLedger: boolean;
}

const FINISH_LABELS: Record<ColorFamily, string> = {
  silver: 'Silver / Nickel',
  copper: 'Copper / Bronze',
  brass: 'Brass / Gold',
  bimetallic: 'Bimetallic',
};

export function AnalyticsDashboard({
  analysis,
  isAnalyzing,
  selectedCoinId,
  onSelectCoin,
  onSaveToLedger,
  isSavedToLedger,
}: AnalyticsDashboardProps) {
  const [colorFilter, setColorFilter] = useState<'all' | ColorFamily>('all');

  if (isAnalyzing && !analysis) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="h-3 w-24 rounded bg-slate-200" />
              <div className="mt-4 h-7 w-20 rounded bg-slate-200" />
            </div>
          ))}
        </div>
        <div className="h-56 animate-pulse rounded-xl border border-slate-200 bg-white p-4" />
      </div>
    );
  }

  if (!analysis) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-8 text-center">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Monetary &amp; Feature Dashboard
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
          Run an analysis to view Python-calculated total coins, monetary breakdown, and per-coin
          size, circularity, and RGB/HSV colour metrics.
        </p>
      </section>
    );
  }

  const { summary, coins } = analysis;
  const filteredCoins =
    colorFilter === 'all' ? coins : coins.filter((c) => c.colorFamily === colorFilter);

  return (
    <div className="space-y-5">
      {/* 4-Column KPI Summary Strip */}
      <section aria-label="Monetary and detection summary" className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Coins Detected</div>
          <div
            data-testid="kpi-total-coins"
            className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-950"
          >
            {summary.totalCoins}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            OpenCV radius range {summary.statistics.minRadiusPx}–{summary.statistics.maxRadiusPx} px
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Monetary Value</div>
          <div
            data-testid="kpi-total-value"
            className="mt-2 font-mono text-2xl font-semibold tabular-nums text-teal-800"
          >
            {summary.totalValueFormatted}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Python Decimal engine · {summary.currency}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Mean Circularity</div>
          <div
            data-testid="kpi-circularity"
            className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-950"
          >
            {summary.statistics.meanCircularity.toFixed(3)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Confidence {Math.round(summary.statistics.meanConfidence * 100)}% avg
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Dominant Denomination</div>
          <div
            data-testid="kpi-dominant"
            className="mt-2 truncate font-display text-xl font-semibold text-slate-950"
          >
            {summary.dominantDenomination ? summary.dominantDenomination.label : 'None'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {summary.dominantDenomination
              ? `${summary.dominantDenomination.count} coins in frame`
              : 'No coins matched'}
          </div>
        </div>
      </section>

      {/* Denomination Breakdown & Python Calculation Ledger */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Denomination Breakdown
            </h3>
            <p className="text-xs text-slate-500">
              Aggregated by Python calculator · {summary.breakdown.length} unique denominations ·{' '}
              {summary.totalValueFormatted} total
            </p>
          </div>

          <button
            type="button"
            onClick={onSaveToLedger}
            disabled={isSavedToLedger || summary.totalCoins === 0}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              isSavedToLedger
                ? 'border border-teal-200 bg-teal-50 text-teal-800'
                : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50'
            }`}
          >
            {isSavedToLedger ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Saved to Ledger</span>
              </>
            ) : (
              <>
                <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save to Ledger</span>
              </>
            )}
          </button>
        </div>

        {summary.breakdown.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            No coins were detected under the current thresholds. Try lowering the Circle Center
            Threshold or adjusting Min/Max Radius.
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-2 pr-4">Denomination</th>
                  <th className="py-2 px-3">Finish</th>
                  <th className="py-2 px-3 text-right">Unit Value</th>
                  <th className="py-2 px-3 text-right">Count</th>
                  <th className="py-2 px-3">Value Share</th>
                  <th className="py-2 pl-3 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.breakdown.map((row) => (
                  <tr key={row.code} className="hover:bg-slate-50/80">
                    <td className="py-2.5 pr-4 font-medium text-slate-900">{row.label}</td>
                    <td className="py-2.5 px-3 text-slate-600">{FINISH_LABELS[row.colorFamily]}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.unitValueFormatted}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {row.count}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-teal-700"
                            style={{ width: `${Math.min(100, row.valueSharePct)}%` }}
                          />
                        </div>
                        <span className="font-mono text-[11px] tabular-nums text-slate-600">
                          {row.valueSharePct.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono font-semibold tabular-nums text-slate-950">
                      {row.subtotalFormatted}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50/70 font-semibold text-slate-950">
                  <td className="py-2.5 pr-4" colSpan={3}>
                    Grand Total ({summary.currency})
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {summary.totalCoins}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] tabular-nums text-slate-600">
                    100.0%
                  </td>
                  <td className="py-2.5 pl-3 text-right font-mono tabular-nums text-teal-800">
                    {summary.totalValueFormatted}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* Per-Coin Extracted Feature Matrix */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Extracted OpenCV Features (Size, Shape &amp; Colour)
            </h3>
            <p className="text-xs text-slate-500">
              Click any row to highlight the corresponding coin on the inspection stage.
            </p>
          </div>

          <div
            role="group"
            aria-label="Filter coins by metallic finish"
            className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            {(['all', 'silver', 'copper', 'brass', 'bimetallic'] as const).map((filterKey) => (
              <button
                key={filterKey}
                type="button"
                onClick={() => setColorFilter(filterKey)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                  colorFilter === filterKey
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {filterKey}
              </button>
            ))}
          </div>
        </div>

        {filteredCoins.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500">
            No coins match the selected metallic finish filter.
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-2 pr-3">ID</th>
                  <th className="py-2 px-3">Identified As</th>
                  <th className="py-2 px-3 text-right">Radius (px)</th>
                  <th className="py-2 px-3 text-right">Est. Diameter</th>
                  <th className="py-2 px-3 text-right">Circularity</th>
                  <th className="py-2 px-3">Mean Colour (HSV)</th>
                  <th className="py-2 px-3">Finish</th>
                  <th className="py-2 pl-3 text-right">Match</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCoins.map((coin) => {
                  const isSelected = coin.id === selectedCoinId;
                  return (
                    <tr
                      key={coin.id}
                      onClick={() => onSelectCoin(isSelected ? null : coin.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2 pr-3 font-mono font-semibold tabular-nums text-slate-700">
                        #{coin.id}
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-900">{coin.label}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                        {coin.radiusPx.toFixed(1)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                        {coin.estimatedDiameterMm.toFixed(2)} mm
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                        {coin.circularity.toFixed(3)}
                      </td>
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums text-slate-700">
                          <span
                            className="h-3.5 w-3.5 shrink-0 rounded-sm border border-slate-300"
                            style={{ backgroundColor: coin.hexColor }}
                            aria-hidden="true"
                          />
                          <span>
                            {coin.meanHsv.h}° / {coin.meanHsv.s}% / {coin.meanHsv.v}%
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-3 capitalize text-slate-700">{coin.colorFamily}</td>
                      <td className="py-2 pl-3 text-right font-mono tabular-nums text-slate-900">
                        {Math.round(coin.confidence * 100)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
