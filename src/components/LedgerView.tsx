import { Trash2 } from 'lucide-react';
import type { LedgerEntry } from '../lib/types';

interface LedgerViewProps {
  entries: LedgerEntry[];
  onDeleteEntry: (id: string) => void;
  onClearLedger: () => void;
}

export function LedgerView({ entries, onDeleteEntry, onClearLedger }: LedgerViewProps) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h1 className="font-display text-lg font-semibold text-slate-950">Scan History Ledger</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Saved coin valuation runs persisted locally in your browser · {entries.length} recorded
            scans
          </p>
        </div>

        {entries.length > 0 && (
          <button
            type="button"
            onClick={onClearLedger}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Clear All Scans
          </button>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-800">No scans recorded yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Analyze a coin image on the Inspector tab and click Save to Ledger to track totals over
            time.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 pl-5 pr-3">Timestamp</th>
                  <th className="py-3 px-3">Source</th>
                  <th className="py-3 px-3">Currency</th>
                  <th className="py-3 px-3 text-right">Coins</th>
                  <th className="py-3 px-3 text-right">Circularity</th>
                  <th className="py-3 px-3">Breakdown</th>
                  <th className="py-3 px-3 text-right">Total Value</th>
                  <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/60">
                    <td className="py-3 pl-5 pr-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {new Date(entry.timestamp).toLocaleString()}
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-900">
                      {entry.sourceName}
                      <span className="ml-2 text-[11px] font-normal capitalize text-slate-500">
                        ({entry.sourceType})
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-slate-700">
                      {entry.currency}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                      {entry.totalCoins}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {entry.meanCircularity.toFixed(3)}
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      {entry.breakdown.map((b) => `${b.count}× ${b.label.split(' ')[0]}`).join(' · ')}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-teal-800">
                      {entry.totalValueFormatted}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteEntry(entry.id)}
                        aria-label={`Delete scan ${entry.sourceName} (${entry.totalValueFormatted})`}
                        className="inline-flex items-center justify-center rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
