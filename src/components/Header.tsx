import { Download, FileText, History, Moon, Printer, ScanSearch, Sun } from 'lucide-react';

export type ActiveTab = 'workspace' | 'ledger' | 'guide';

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  committedTrayCount: number;
  onExportCsv: () => void;
  onPrintPdf: () => void;
}

export function Header({
  activeTab,
  onTabChange,
  theme,
  onToggleTheme,
  committedTrayCount,
  onExportCsv,
  onPrintPdf,
}: HeaderProps) {
  const navItems: Array<{ id: ActiveTab; label: string; icon: typeof ScanSearch }> = [
    { id: 'workspace', label: 'Counting Workspace', icon: ScanSearch },
    {
      id: 'ledger',
      label: committedTrayCount > 0 ? `Session Ledger (${committedTrayCount})` : 'Session Ledger',
      icon: History,
    },
    { id: 'guide', label: 'API & Training Guide', icon: FileText },
  ];

  return (
    <header className="no-print sticky top-0 z-30 border-b border-stone-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-auto min-h-14 py-2 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Brand */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-stone-900 dark:bg-teal-600 text-amber-300 dark:text-white flex items-center justify-center shrink-0 font-display font-bold text-base">
            ₹
          </div>
          <div>
            <div className="font-display font-bold text-base tracking-tight text-stone-900 dark:text-slate-100 leading-tight">
              HundiVision
            </div>
            <div className="text-[11px] text-stone-500 dark:text-slate-400 leading-tight">
              Temple Hundi INR Coin Counter &amp; Auditor
            </div>
          </div>
        </div>

        {/* Center: Primary Navigation */}
        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-1 border border-stone-200 dark:border-slate-800 rounded-lg p-0.5 bg-stone-100/70 dark:bg-slate-950/60"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-stone-900 dark:text-slate-100 shadow-xs'
                    : 'text-stone-600 dark:text-slate-400 hover:text-stone-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Theme + Exports */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            data-testid="theme-toggle"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-700 text-xs font-medium transition-colors cursor-pointer"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-stone-600" />
                <span>Dark</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-700 text-xs font-medium transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>

          <button
            type="button"
            onClick={onPrintPdf}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-stone-900 dark:bg-teal-600 hover:bg-stone-800 dark:hover:bg-teal-500 text-white text-xs font-medium transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Print Audit PDF</span>
          </button>
        </div>
      </div>
    </header>
  );
}
