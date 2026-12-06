import { AlertCircle, Check, CheckCircle2, PlusCircle } from 'lucide-react';
import { INR_DENOMINATIONS, INR_SPECS } from '../lib/inrSpecs';
import type {
  DetectedInrCoin,
  HundiSession,
  HundiSummary,
  InrDenomination,
} from '../lib/hundiTypes';
import type { SessionTotals } from '../lib/hundiSession';

interface HundiLedgerPanelProps {
  summary: HundiSummary | null;
  coins: DetectedInrCoin[];
  session: HundiSession;
  sessionTotals: SessionTotals;
  confidenceThreshold: number;
  selectedCoinId: number | null;
  highlightedDenomination: InrDenomination | null;
  isLoading: boolean;
  trayCommittedFeedback: boolean;
  onThresholdChange: (next: number) => void;
  onHighlightDenomination: (denom: InrDenomination | null) => void;
  onSelectCoin: (coinId: number) => void;
  onConfirmCoin: (coinId: number) => void;
  onReassignCoin: (coinId: number, denom: InrDenomination) => void;
  onCommitTray: () => void;
  onUpdateSessionMeta: (
    partial: Partial<Pick<HundiSession, 'templeName' | 'hundiId' | 'counterName' | 'verifierName'>>
  ) => void;
}

export function HundiLedgerPanel({
  summary,
  coins,
  session,
  sessionTotals,
  confidenceThreshold,
  selectedCoinId,
  highlightedDenomination,
  isLoading,
  trayCommittedFeedback,
  onThresholdChange,
  onHighlightDenomination,
  onSelectCoin,
  onConfirmCoin,
  onReassignCoin,
  onCommitTray,
  onUpdateSessionMeta,
}: HundiLedgerPanelProps) {
  const lowConfidenceCoins = coins.filter((c) => c.reviewStatus === 'needs_review');

  return (
    <aside className="flex flex-col gap-3">
      {/* Grand Totals Hero Card */}
      <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
              Current Tray Total
            </div>
            <div
              data-testid="tray-grand-total"
              className="mt-0.5 text-3xl sm:text-4xl font-display font-bold tabular-nums tracking-tight text-stone-900 dark:text-white"
            >
              {summary ? summary.totalValueFormatted : '₹0.00'}
            </div>
            <div className="mt-1 text-xs text-stone-600 dark:text-slate-400 font-mono tabular-nums">
              {summary ? `${summary.totalCoins} coins` : '0 coins'}
              {summary && summary.lowConfidenceCount > 0
                ? ` · ${summary.lowConfidenceCount} flagged for review`
                : ' · All verified'}
            </div>
          </div>

          <div className="text-right">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
              Session Total
            </div>
            <div
              data-testid="session-grand-total"
              className="mt-0.5 text-lg font-display font-bold tabular-nums text-teal-700 dark:text-teal-400"
            >
              {sessionTotals.totalValueFormatted}
            </div>
            <div className="text-[11px] text-stone-500 dark:text-slate-400 font-mono tabular-nums">
              {sessionTotals.trayCount} {sessionTotals.trayCount === 1 ? 'tray' : 'trays'} ·{' '}
              {sessionTotals.totalCoins} coins
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onCommitTray}
          disabled={isLoading || coins.length === 0}
          data-testid="commit-tray-btn"
          className="mt-3.5 w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-stone-900 dark:bg-teal-600 hover:bg-stone-800 dark:hover:bg-teal-500 disabled:opacity-45 text-white text-xs font-semibold transition-colors cursor-pointer"
        >
          <PlusCircle className="w-4 h-4" />
          <span>
            {trayCommittedFeedback
              ? `Tray #${session.trays.length} Added to Session`
              : `Commit Tray #${session.trays.length + 1} to Session`}
          </span>
        </button>
      </div>

      {/* Low-Confidence Review Queue & Threshold */}
      <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5">
            {lowConfidenceCoins.length > 0 ? (
              <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            )}
            <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-800 dark:text-slate-200">
              Review Queue ({lowConfidenceCoins.length})
            </h2>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-stone-600 dark:text-slate-400">
            <span>Threshold</span>
            <span className="font-mono tabular-nums font-semibold text-stone-900 dark:text-slate-100">
              {Math.round(confidenceThreshold * 100)}%
            </span>
          </div>
        </div>

        <input
          type="range"
          aria-label="Confidence review threshold"
          min={0.5}
          max={0.95}
          step={0.05}
          value={confidenceThreshold}
          onChange={(e) => onThresholdChange(Number(e.target.value))}
          className="w-full accent-amber-600 dark:accent-amber-500 mb-2.5"
        />

        {lowConfidenceCoins.length > 0 ? (
          <div className="flex flex-col gap-1.5 max-h-48 overflow-y-auto pr-0.5">
            {lowConfidenceCoins.map((coin) => {
              const isSelected = coin.id === selectedCoinId;
              return (
                <div
                  key={coin.id}
                  onClick={() => onSelectCoin(coin.id)}
                  className={`rounded-lg border p-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-amber-500 bg-amber-100/80 dark:bg-amber-900/40'
                      : 'border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/60 dark:hover:bg-amber-950/50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-stone-900 dark:text-slate-100 font-mono tabular-nums">
                      #{coin.id} · {INR_SPECS[coin.denomination].shortLabel} ({Math.round(coin.confidence * 100)}%)
                    </div>
                    <div className="text-[11px] text-stone-600 dark:text-slate-400 truncate">
                      {coin.series_era}
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <select
                      aria-label={`Reassign coin ${coin.id}`}
                      value={coin.denomination}
                      onChange={(e) => onReassignCoin(coin.id, e.target.value as InrDenomination)}
                      className="rounded border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 py-1 text-[11px] font-mono text-stone-900 dark:text-slate-100"
                    >
                      {INR_DENOMINATIONS.map((d) => (
                        <option key={d} value={d}>
                          {INR_SPECS[d].shortLabel}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => onConfirmCoin(coin.id)}
                      title="Confirm classification"
                      className="p-1.5 rounded bg-teal-700 hover:bg-teal-600 text-white cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-stone-500 dark:text-slate-400">
            All detected coins meet the {Math.round(confidenceThreshold * 100)}% confidence threshold.
          </p>
        )}
      </div>

      {/* Live Itemized INR Denomination Breakdown */}
      <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-800 dark:text-slate-200">
            INR Denomination Breakdown
          </h2>
          <span className="text-[11px] text-stone-500 dark:text-slate-400">
            Hover row to highlight
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-stone-200 dark:border-slate-800 text-stone-500 dark:text-slate-400 text-left">
                <th className="py-1.5 font-medium">Denom</th>
                <th className="py-1.5 font-medium text-right">Coins</th>
                <th className="py-1.5 font-medium text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-slate-800/80">
              {INR_DENOMINATIONS.map((denom) => {
                const spec = INR_SPECS[denom];
                const row = summary?.breakdown.find((b) => b.denomination === denom);
                const count = row?.count ?? 0;
                const isHighlighted = highlightedDenomination === denom;

                return (
                  <tr
                    key={denom}
                    onMouseEnter={() => count > 0 && onHighlightDenomination(denom)}
                    onMouseLeave={() => onHighlightDenomination(null)}
                    className={`transition-colors ${
                      count > 0 ? 'cursor-pointer' : 'opacity-45'
                    } ${
                      isHighlighted
                        ? 'bg-stone-100 dark:bg-slate-800'
                        : 'hover:bg-stone-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <td className="py-2 pr-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center justify-center w-9 py-0.5 rounded text-[11px] font-mono font-semibold ${spec.badgeBgClass} ${spec.badgeTextClass}`}
                        >
                          {spec.shortLabel}
                        </span>
                        <span className="text-stone-700 dark:text-slate-300 font-medium">
                          {spec.label}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums font-medium text-stone-900 dark:text-slate-100">
                      {count}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums font-semibold text-stone-900 dark:text-slate-100">
                      {row ? row.subtotalFormatted : '₹0.00'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Temple & Counter Metadata */}
      <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-800 dark:text-slate-200 mb-2.5">
          Hundi Audit Details
        </h2>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <label className="block text-[11px] text-stone-500 dark:text-slate-400 mb-1">
              Temple / Trust
            </label>
            <input
              type="text"
              value={session.templeName}
              onChange={(e) => onUpdateSessionMeta({ templeName: e.target.value })}
              placeholder="Temple Trust Name"
              className="w-full rounded-md border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-1.5 text-stone-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] text-stone-500 dark:text-slate-400 mb-1">
              Hundi Box ID
            </label>
            <input
              type="text"
              value={session.hundiId}
              onChange={(e) => onUpdateSessionMeta({ hundiId: e.target.value })}
              placeholder="HUNDI-01"
              className="w-full rounded-md border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-1.5 font-mono text-stone-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] text-stone-500 dark:text-slate-400 mb-1">
              Counter Staff
            </label>
            <input
              type="text"
              value={session.counterName}
              onChange={(e) => onUpdateSessionMeta({ counterName: e.target.value })}
              placeholder="Staff name"
              className="w-full rounded-md border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-1.5 text-stone-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] text-stone-500 dark:text-slate-400 mb-1">
              Verifier / Trustee
            </label>
            <input
              type="text"
              value={session.verifierName}
              onChange={(e) => onUpdateSessionMeta({ verifierName: e.target.value })}
              placeholder="Verifier name"
              className="w-full rounded-md border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 px-2 py-1.5 text-stone-900 dark:text-slate-100"
            />
          </div>
        </div>
      </div>
    </aside>
  );
}
