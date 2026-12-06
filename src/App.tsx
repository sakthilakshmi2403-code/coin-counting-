import { useCallback, useEffect, useMemo, useState } from 'react';
import { Header, type ActiveTab } from './components/Header';
import { HundiCanvasPanel } from './components/HundiCanvasPanel';
import { HundiLedgerPanel } from './components/HundiLedgerPanel';
import { PrintableAuditSheet } from './components/PrintableAuditSheet';
import { SessionAuditView } from './components/SessionAuditView';
import { TrainingGuideView } from './components/TrainingGuideView';
import {
  aggregateSessionTrays,
  applyCoinReassignment,
  applyThresholdStatus,
  buildSessionCsv,
  confirmCoinReview,
  removeCoinDetection,
} from './lib/hundiSession';
import { HUNDI_SAMPLE_TRAYS, INR_DENOMINATIONS, INR_SPECS } from './lib/inrSpecs';
import type {
  AnalyzeCoinsResponse,
  AuditEvent,
  DetectedInrCoin,
  HundiAnalysisConfig,
  HundiSession,
  HundiSummary,
  InrDenomination,
  TrayRecord,
} from './lib/hundiTypes';

const INITIAL_CONFIG: HundiAnalysisConfig = {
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

function makeSessionId(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `HUNDI-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${hh}${mm}`;
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
    }
    return 'light';
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>('workspace');
  const [config, setConfig] = useState<HundiAnalysisConfig>(INITIAL_CONFIG);

  const [activeSampleId, setActiveSampleId] = useState<string | null>(HUNDI_SAMPLE_TRAYS[0].id);
  const [uploadedDataUrl, setUploadedDataUrl] = useState<string | null>(null);
  const [currentSourceName, setCurrentSourceName] = useState<string>(HUNDI_SAMPLE_TRAYS[0].title);

  const [analysis, setAnalysis] = useState<AnalyzeCoinsResponse | null>(null);
  const [coins, setCoins] = useState<DetectedInrCoin[]>([]);
  const [summary, setSummary] = useState<HundiSummary | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedCoinId, setSelectedCoinId] = useState<number | null>(null);
  const [highlightedDenomination, setHighlightedDenomination] = useState<InrDenomination | null>(
    null
  );
  const [trayEditedCount, setTrayEditedCount] = useState<number>(0);
  const [trayCommittedFeedback, setTrayCommittedFeedback] = useState<boolean>(false);

  const [session, setSession] = useState<HundiSession>(() => ({
    sessionId: makeSessionId(),
    templeName: 'Sri Kapaleeshwarar Temple Trust',
    hundiId: 'HUNDI-04',
    counterName: '',
    verifierName: '',
    startedAt: new Date().toISOString(),
    trays: [],
    auditTrail: [],
  }));

  const sessionTotals = useMemo(() => aggregateSessionTrays(session.trays), [session.trays]);

  // Sync theme toggle to <html> & localStorage
  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', next === 'dark');
      try {
        localStorage.setItem('hundivision-theme', next);
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  }, []);

  const analyzeTray = useCallback(
    async (opts: {
      sampleId?: string | null;
      dataUrl?: string | null;
      nextConfig?: HundiAnalysisConfig;
    }) => {
      const targetConfig = opts.nextConfig ?? config;
      setIsLoading(true);
      setErrorMsg(null);
      setSelectedCoinId(null);
      setHighlightedDenomination(null);
      setTrayEditedCount(0);
      setTrayCommittedFeedback(false);

      try {
        const res = await fetch('/api/analyze-coins', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sampleKey: opts.dataUrl ? undefined : opts.sampleId ?? HUNDI_SAMPLE_TRAYS[0].id,
            imageDataUrl: opts.dataUrl ?? undefined,
            config: targetConfig,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to analyze coin tray.');
        }
        const payload = data as AnalyzeCoinsResponse;
        setAnalysis(payload);
        setCoins(payload.coins);
        setSummary(payload.summary);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Coin tray analysis failed.');
      } finally {
        setIsLoading(false);
      }
    },
    [config]
  );

  // Initial load on mount
  useEffect(() => {
    analyzeTray({ sampleId: HUNDI_SAMPLE_TRAYS[0].id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const recalculateWithPython = useCallback(
    async (nextCoins: DetectedInrCoin[], nextThreshold: number) => {
      try {
        const res = await fetch('/api/recalculate-coins', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            coins: nextCoins,
            confidenceThreshold: nextThreshold,
          }),
        });
        const data = await res.json();
        if (res.ok && data.summary) {
          setSummary(data.summary as HundiSummary);
        }
      } catch {
        // Retain last summary if network drops transiently
      }
    },
    []
  );

  const appendAuditEvent = useCallback(
    (action: AuditEvent['action'], details: string) => {
      setSession((prev) => ({
        ...prev,
        auditTrail: [
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timestamp: new Date().toISOString(),
            trayNumber: prev.trays.length + 1,
            action,
            details,
          },
          ...prev.auditTrail,
        ],
      }));
    },
    []
  );

  const handleReassignCoin = useCallback(
    (coinId: number, newDenom: InrDenomination) => {
      const target = coins.find((c) => c.id === coinId);
      if (!target) return;
      const oldShort = INR_SPECS[target.denomination].shortLabel;
      const newShort = INR_SPECS[newDenom].shortLabel;

      const updated = applyCoinReassignment(coins, coinId, newDenom);
      setCoins(updated);
      setTrayEditedCount((c) => c + 1);
      appendAuditEvent('reassigned', `Coin #${coinId}: ${oldShort} → ${newShort}`);
      recalculateWithPython(updated, config.confidenceThreshold);
    },
    [appendAuditEvent, coins, config.confidenceThreshold, recalculateWithPython]
  );

  const handleConfirmCoin = useCallback(
    (coinId: number) => {
      const target = coins.find((c) => c.id === coinId);
      if (!target) return;
      const updated = confirmCoinReview(coins, coinId);
      setCoins(updated);
      appendAuditEvent(
        'confirmed',
        `Coin #${coinId} (${INR_SPECS[target.denomination].shortLabel}) verified`
      );
      recalculateWithPython(updated, config.confidenceThreshold);
    },
    [appendAuditEvent, coins, config.confidenceThreshold, recalculateWithPython]
  );

  const handleRemoveCoin = useCallback(
    (coinId: number) => {
      const target = coins.find((c) => c.id === coinId);
      if (!target) return;
      const updated = removeCoinDetection(coins, coinId);
      setCoins(updated);
      if (selectedCoinId === coinId) setSelectedCoinId(null);
      setTrayEditedCount((c) => c + 1);
      appendAuditEvent(
        'removed',
        `Removed false positive Coin #${coinId} (${INR_SPECS[target.denomination].shortLabel})`
      );
      recalculateWithPython(updated, config.confidenceThreshold);
    },
    [appendAuditEvent, coins, config.confidenceThreshold, recalculateWithPython, selectedCoinId]
  );

  const handleThresholdChange = useCallback(
    (nextThreshold: number) => {
      setConfig((prev) => ({ ...prev, confidenceThreshold: nextThreshold }));
      const updated = applyThresholdStatus(coins, nextThreshold);
      setCoins(updated);
      recalculateWithPython(updated, nextThreshold);
    },
    [coins, recalculateWithPython]
  );

  const handleCommitTray = useCallback(() => {
    if (!summary || coins.length === 0) return;
    const nextNumber = session.trays.length + 1;
    const newTray: TrayRecord = {
      id: `tray-${Date.now()}`,
      trayNumber: nextNumber,
      timestamp: new Date().toISOString(),
      sourceName: currentSourceName,
      totalCoins: summary.totalCoins,
      totalValue: summary.totalValue,
      totalValueFormatted: summary.totalValueFormatted,
      breakdown: summary.breakdown,
      correctedCount: trayEditedCount,
    };

    setSession((prev) => ({
      ...prev,
      trays: [...prev.trays, newTray],
      auditTrail: [
        {
          id: `${Date.now()}-commit`,
          timestamp: newTray.timestamp,
          trayNumber: nextNumber,
          action: 'tray_committed',
          details: `Committed Tray #${nextNumber} (${summary.totalCoins} coins · ${summary.totalValueFormatted})`,
        },
        ...prev.auditTrail,
      ],
    }));

    setTrayCommittedFeedback(true);
    setTimeout(() => setTrayCommittedFeedback(false), 2600);
  }, [coins.length, currentSourceName, session.trays.length, summary, trayEditedCount]);

  // Keyboard shortcuts when a coin is selected in Counting Workspace
  useEffect(() => {
    if (activeTab !== 'workspace') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (coins.length === 0) return;

      if (e.key === '[' || e.key === ']') {
        e.preventDefault();
        const dir = e.key === ']' ? 1 : -1;
        if (selectedCoinId === null) {
          setSelectedCoinId(coins[0].id);
        } else {
          const idx = coins.findIndex((c) => c.id === selectedCoinId);
          setSelectedCoinId(coins[(idx + dir + coins.length) % coins.length].id);
        }
        return;
      }

      if (selectedCoinId === null) return;

      const idxNum = Number(e.key);
      if (idxNum >= 1 && idxNum <= 6) {
        e.preventDefault();
        handleReassignCoin(selectedCoinId, INR_DENOMINATIONS[idxNum - 1]);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleConfirmCoin(selectedCoinId);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleRemoveCoin(selectedCoinId);
      } else if (e.key === 'Escape') {
        setSelectedCoinId(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    coins,
    handleConfirmCoin,
    handleReassignCoin,
    handleRemoveCoin,
    selectedCoinId,
  ]);

  const handleExportCsv = useCallback(() => {
    const effectiveSession: HundiSession =
      session.trays.length > 0 || !summary
        ? session
        : {
            ...session,
            trays: [
              {
                id: 'draft-tray',
                trayNumber: 1,
                timestamp: new Date().toISOString(),
                sourceName: `${currentSourceName} (Draft)`,
                totalCoins: summary.totalCoins,
                totalValue: summary.totalValue,
                totalValueFormatted: summary.totalValueFormatted,
                breakdown: summary.breakdown,
                correctedCount: trayEditedCount,
              },
            ],
          };

    const csv = buildSessionCsv(effectiveSession);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${session.sessionId.toLowerCase()}-audit-ledger.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [currentSourceName, session, summary, trayEditedCount]);

  const handlePrintPdf = useCallback(() => {
    window.print();
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-stone-50 text-stone-900 dark:bg-slate-950 dark:text-slate-100">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        theme={theme}
        onToggleTheme={toggleTheme}
        committedTrayCount={session.trays.length}
        onExportCsv={handleExportCsv}
        onPrintPdf={handlePrintPdf}
      />

      <main className="no-print flex-1">
        {activeTab === 'workspace' && (
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-7 xl:col-span-8">
              <HundiCanvasPanel
                analysis={analysis}
                coins={coins}
                isLoading={isLoading}
                errorMsg={errorMsg}
                activeSampleId={activeSampleId}
                selectedCoinId={selectedCoinId}
                highlightedDenomination={highlightedDenomination}
                config={config}
                onSelectSample={(id) => {
                  const meta = HUNDI_SAMPLE_TRAYS.find((t) => t.id === id);
                  setActiveSampleId(id);
                  setUploadedDataUrl(null);
                  setCurrentSourceName(meta?.title ?? 'Sample Hundi Tray');
                  analyzeTray({ sampleId: id, dataUrl: null });
                }}
                onUploadDataUrl={(dataUrl, sourceName) => {
                  setActiveSampleId(null);
                  setUploadedDataUrl(dataUrl);
                  setCurrentSourceName(sourceName);
                  analyzeTray({ sampleId: null, dataUrl });
                }}
                onSelectCoin={setSelectedCoinId}
                onReassignCoin={handleReassignCoin}
                onConfirmCoin={handleConfirmCoin}
                onRemoveCoin={handleRemoveCoin}
                onUpdateConfig={(partial) => {
                  const nextCfg = { ...config, ...partial };
                  setConfig(nextCfg);
                  if (typeof partial.useMockFallback === 'boolean') {
                    analyzeTray({
                      sampleId: activeSampleId,
                      dataUrl: uploadedDataUrl,
                      nextConfig: nextCfg,
                    });
                  }
                }}
                onRerunAnalysis={() =>
                  analyzeTray({ sampleId: activeSampleId, dataUrl: uploadedDataUrl })
                }
              />
            </div>

            <div className="lg:col-span-5 xl:col-span-4">
              <HundiLedgerPanel
                summary={summary}
                coins={coins}
                session={session}
                sessionTotals={sessionTotals}
                confidenceThreshold={config.confidenceThreshold}
                selectedCoinId={selectedCoinId}
                highlightedDenomination={highlightedDenomination}
                isLoading={isLoading}
                trayCommittedFeedback={trayCommittedFeedback}
                onThresholdChange={handleThresholdChange}
                onHighlightDenomination={setHighlightedDenomination}
                onSelectCoin={setSelectedCoinId}
                onConfirmCoin={handleConfirmCoin}
                onReassignCoin={handleReassignCoin}
                onCommitTray={handleCommitTray}
                onUpdateSessionMeta={(partial) =>
                  setSession((prev) => ({ ...prev, ...partial }))
                }
              />
            </div>
          </div>
        )}

        {activeTab === 'ledger' && (
          <SessionAuditView
            session={session}
            sessionTotals={sessionTotals}
            onRemoveTray={(trayId) =>
              setSession((prev) => ({
                ...prev,
                trays: prev.trays.filter((t) => t.id !== trayId),
              }))
            }
            onResetSession={() =>
              setSession((prev) => ({
                ...prev,
                sessionId: makeSessionId(),
                startedAt: new Date().toISOString(),
                trays: [],
                auditTrail: [],
              }))
            }
            onExportCsv={handleExportCsv}
            onPrintPdf={handlePrintPdf}
          />
        )}

        {activeTab === 'guide' && <TrainingGuideView />}
      </main>

      <PrintableAuditSheet
        session={session}
        sessionTotals={sessionTotals}
        currentTraySummary={summary}
      />
    </div>
  );
}
