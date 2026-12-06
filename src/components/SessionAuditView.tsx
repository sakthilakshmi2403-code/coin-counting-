import { Download, Printer, RotateCcw, Trash2 } from 'lucide-react';
import { INR_SPECS } from '../lib/inrSpecs';
import type { HundiSession } from '../lib/hundiTypes';
import type { SessionTotals } from '../lib/hundiSession';

interface SessionAuditViewProps {
  session: HundiSession;
  sessionTotals: SessionTotals;
  onRemoveTray: (trayId: string) => void;
  onResetSession: () => void;
  onExportCsv: () => void;
  onPrintPdf: () => void;
}

export function SessionAuditView({
  session,
  sessionTotals,
  onRemoveTray,
  onResetSession,
  onExportCsv,
  onPrintPdf,
}: SessionAuditViewProps) {
  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 flex flex-col gap-5">
      {/* Top Session Summary Header */}
      <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
            {session.templeName || 'Temple Hundi Trust'} · {session.hundiId || 'HUNDI-01'}
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-4">
            <h1 className="text-3xl font-display font-bold tabular-nums text-stone-900 dark:text-white">
              {sessionTotals.totalValueFormatted}
            </h1>
            <span className="text-xs font-mono tabular-nums text-stone-600 dark:text-slate-400">
              {sessionTotals.trayCount} {sessionTotals.trayCount === 1 ? 'tray' : 'trays'} ·{' '}
              {sessionTotals.totalCoins} coins · {sessionTotals.totalCorrected} manual edits
            </span>
          </div>
          <div className="mt-1 text-xs text-stone-500 dark:text-slate-400">
            Counter: {session.counterName || 'Unassigned'} · Verifier:{' '}
            {session.verifierName || 'Unassigned'} · Session {session.sessionId}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportCsv}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 text-xs font-medium text-stone-800 dark:text-slate-200 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV Ledger</span>
          </button>
          <button
            type="button"
            onClick={onPrintPdf}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-stone-900 dark:bg-teal-600 hover:bg-stone-800 dark:hover:bg-teal-500 text-white text-xs font-medium cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Trust PDF Summary</span>
          </button>
          <button
            type="button"
            onClick={onResetSession}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-200 dark:border-slate-700 text-xs font-medium text-stone-600 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-900 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>New Session</span>
          </button>
        </div>
      </div>

      {/* Cumulative Denomination Summary + Tray History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-800 dark:text-slate-200 mb-3">
            Cumulative Denomination Summary
          </h2>
          {sessionTotals.breakdown.length > 0 ? (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-stone-200 dark:border-slate-800 text-stone-500 dark:text-slate-400 text-left">
                  <th className="py-1.5 font-medium">Denomination</th>
                  <th className="py-1.5 font-medium text-right">Coins</th>
                  <th className="py-1.5 font-medium text-right">Share</th>
                  <th className="py-1.5 font-medium text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-slate-800">
                {sessionTotals.breakdown.map((row) => {
                  const spec = INR_SPECS[row.denomination];
                  return (
                    <tr key={row.denomination}>
                      <td className="py-2">
                        <span
                          className={`inline-flex items-center justify-center w-9 py-0.5 rounded text-[11px] font-mono font-semibold mr-2 ${spec.badgeBgClass} ${spec.badgeTextClass}`}
                        >
                          {row.shortLabel}
                        </span>
                        <span className="text-stone-800 dark:text-slate-200 font-medium">
                          {row.label}
                        </span>
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-stone-900 dark:text-slate-100">
                        {row.count}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-stone-500 dark:text-slate-400">
                        {row.valueSharePct.toFixed(1)}%
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums font-semibold text-stone-900 dark:text-slate-100">
                        {row.subtotalFormatted}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="text-xs text-stone-500 dark:text-slate-400 py-4">
              No trays committed yet. Inspect a tray in the Counting Workspace and click Commit Tray to record it here.
            </p>
          )}
        </div>

        <div className="lg:col-span-7 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-800 dark:text-slate-200 mb-3">
            Tray-by-Tray Hundi History
          </h2>
          {session.trays.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-slate-800 text-stone-500 dark:text-slate-400 text-left">
                    <th className="py-1.5 font-medium">Tray</th>
                    <th className="py-1.5 font-medium">Timestamp</th>
                    <th className="py-1.5 font-medium">Source</th>
                    <th className="py-1.5 font-medium text-right">Coins</th>
                    <th className="py-1.5 font-medium text-right">Edits</th>
                    <th className="py-1.5 font-medium text-right">Total</th>
                    <th className="py-1.5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-slate-800">
                  {session.trays.map((tray) => (
                    <tr key={tray.id}>
                      <td className="py-2 font-mono font-semibold text-stone-900 dark:text-slate-100">
                        #{tray.trayNumber}
                      </td>
                      <td className="py-2 font-mono text-stone-600 dark:text-slate-400 whitespace-nowrap">
                        {new Date(tray.timestamp).toLocaleTimeString()}
                      </td>
                      <td className="py-2 text-stone-800 dark:text-slate-200">
                        <div>{tray.sourceName}</div>
                        <div className="text-[11px] font-mono text-stone-500 dark:text-slate-400">
                          {tray.breakdown.map((b) => `${b.shortLabel}×${b.count}`).join(' · ')}
                        </div>
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-stone-900 dark:text-slate-100">
                        {tray.totalCoins}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-stone-600 dark:text-slate-400">
                        {tray.correctedCount}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums font-semibold text-stone-900 dark:text-slate-100">
                        {tray.totalValueFormatted}
                      </td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() => onRemoveTray(tray.id)}
                          aria-label={`Remove tray ${tray.trayNumber}`}
                          className="p-1 rounded text-stone-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-stone-500 dark:text-slate-400 py-4">
              Tray history populates sequentially as each counted tray is committed.
            </p>
          )}
        </div>
      </div>

      {/* Audit Trail Log */}
      <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-800 dark:text-slate-200 mb-3">
          Audit Trail ({session.auditTrail.length} Events)
        </h2>
        {session.auditTrail.length > 0 ? (
          <div className="divide-y divide-stone-100 dark:divide-slate-800 max-h-72 overflow-y-auto text-xs">
            {session.auditTrail.map((ev) => (
              <div key={ev.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[11px] text-stone-500 dark:text-slate-400">
                    {new Date(ev.timestamp).toLocaleTimeString()}
                  </span>
                  <span className="font-mono text-[11px] font-semibold uppercase text-stone-700 dark:text-slate-300">
                    Tray #{ev.trayNumber} · {ev.action.replace('_', ' ')}
                  </span>
                  <span className="text-stone-800 dark:text-slate-200">{ev.details}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-stone-500 dark:text-slate-400">
            Manual reassignments, low-confidence confirmations, false-positive removals, and tray commits are logged here.
          </p>
        )}
      </div>
    </div>
  );
}
