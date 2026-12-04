import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext.tsx';
import {
  X,
  Search,
  Check,
  Plus,
  AlertCircle,
  CheckCircle2,
  TrendingUp,
  RefreshCw,
  Info,
} from 'lucide-react';
import type { MarketSymbol } from '../../types/index.ts';

function formatTickAge(iso?: string): string {
  if (!iso) return 'No tick received yet';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  const timeStr = new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  if (diffSec < 60) return `${timeStr} (${diffSec}s ago)`;
  return `${timeStr} (${Math.floor(diffSec / 60)}m ago)`;
}

function formatPrice(val: number | null, digits: number): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return val.toFixed(Math.min(6, Math.max(1, digits)));
}

export const SymbolSelectorModal: React.FC = () => {
  const {
    isSymbolModalOpen,
    setIsSymbolModalOpen,
    symbols,
    isResyncingSymbols,
    resyncSymbols,
    addCustomSymbol,
    selectedRobot,
    updateRobotSymbols,
    showToast,
  } = useTrading();

  const [search, setSearch] = useState('');
  const [customSymbol, setCustomSymbol] = useState('');
  const [addingCustom, setAddingCustom] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [expandedDiagnostic, setExpandedDiagnostic] = useState<string | null>(null);

  if (!isSymbolModalOpen) return null;

  const categories = ['All', 'Metals', 'Crypto', 'Indices', 'Forex', 'Synthetics'];

  const mergedSymbols: MarketSymbol[] = [
    ...symbols,
    ...selectedRobot.assignedSymbols
      .filter(sym => !symbols.some(s => s.symbol.toUpperCase() === sym.toUpperCase()))
      .map(sym => ({
        symbol: sym,
        normalizedSymbol: sym.toUpperCase(),
        displayName: 'Custom Broker Instrument',
        category: 'Forex' as const,
        digits: 5,
        pointSize: 0.00001,
        minLot: 0.01,
        maxLot: 100,
        lotStep: 0.01,
        bid: null,
        ask: null,
        spread: null,
        enabled: true,
        syncStatus: 'not_synced' as const,
        syncSource: 'none' as const,
        syncReason: 'Click Resync Symbols to resolve broker symbol mapping and live quote.',
      })),
  ];

  const syncedCount = mergedSymbols.filter(s => s.syncStatus === 'synced' && s.bid !== null).length;
  const notSyncedCount = mergedSymbols.length - syncedCount;

  const filtered = mergedSymbols.filter(s => {
    const matchCat = activeCategory === 'All' || s.category === activeCategory;
    const q = search.toLowerCase();
    const matchSearch =
      s.symbol.toLowerCase().includes(q) ||
      s.displayName.toLowerCase().includes(q) ||
      (s.brokerSymbol || '').toLowerCase().includes(q) ||
      (s.normalizedSymbol || '').toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  const handleAddCustom = async () => {
    const raw = customSymbol.trim();
    if (!raw || addingCustom) return;
    setAddingCustom(true);
    try {
      const res = await addCustomSymbol(raw);
      const resolvedName = res.symbol?.symbol || raw;
      if (res.ok) {
        if (!selectedRobot.assignedSymbols.includes(resolvedName)) {
          await updateRobotSymbols(selectedRobot.id, [...selectedRobot.assignedSymbols, resolvedName]);
        }
        setCustomSymbol('');
      } else if (res.error) {
        showToast(res.error);
      }
    } finally {
      setAddingCustom(false);
    }
  };

  const toggleRobotSymbol = (sym: string) => {
    let updated: string[];
    if (selectedRobot.assignedSymbols.includes(sym)) {
      updated = selectedRobot.assignedSymbols.filter(s => s !== sym);
    } else {
      updated = [...selectedRobot.assignedSymbols, sym];
    }
    void updateRobotSymbols(selectedRobot.id, updated);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-md">
      <div className="cyber-panel rounded-3xl w-full max-w-xl p-5 max-h-[90vh] flex flex-col shadow-2xl border-[#E2E8F0] dark:border-white/20">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2E8F0] dark:border-white/10">
          <div>
            <h2 className="text-base font-black uppercase tracking-wider text-[#0F172A] dark:text-white flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-[var(--accent-color)]" />
              Trading Symbols & Sync Health
            </h2>
            <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
              Target instruments for <span className="text-[var(--accent-color)] font-bold">{selectedRobot.displayName}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isResyncingSymbols}
              onClick={() => void resyncSymbols()}
              className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold flex items-center gap-1.5 transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isResyncingSymbols ? 'animate-spin' : ''}`} />
              {isResyncingSymbols ? 'Syncing...' : 'Resync Symbols'}
            </button>
            <button
              type="button"
              onClick={() => setIsSymbolModalOpen(false)}
              className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sync Health Summary Strip */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-zinc-900/70 border border-[#E2E8F0] dark:border-white/10 text-[11px]">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {syncedCount} Synced / Good
            </span>
            <span className="flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-400">
              <AlertCircle className="w-3.5 h-3.5" />
              {notSyncedCount} Not Synced
            </span>
          </div>
          <span className="text-[10px] text-slate-500 dark:text-zinc-400">
            Tap <Info className="w-3 h-3 inline -mt-0.5" /> on any symbol for live tick diagnostics
          </span>
        </div>

        {/* Search & Custom Broker Symbol Input */}
        <div className="mt-3 space-y-2">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400 dark:text-zinc-500" />
            <input
              type="text"
              placeholder="Search symbol (e.g. XAUUSD, XAUUSDm, BTCUSD, EURUSD)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-[#0F172A] dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 outline-none focus:border-[var(--accent-color)]"
            />
          </div>

          {/* Add custom broker symbol with suffix (e.g. XAUUSDm, BTCUSD.a, EURUSD.r) */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Add broker suffix symbol (e.g. XAUUSDm, EURUSD.r, BTCUSDc)..."
              value={customSymbol}
              onChange={(e) => setCustomSymbol(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleAddCustom();
              }}
              className="flex-1 bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-1.5 text-xs text-[#0F172A] dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 outline-none focus:border-[var(--accent-color)]"
            />
            <button
              type="button"
              disabled={addingCustom || !customSymbol.trim()}
              onClick={() => void handleAddCustom()}
              className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 disabled:opacity-50 text-xs font-bold text-[#0F172A] dark:text-white flex items-center gap-1 shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> {addingCustom ? 'Adding...' : 'Add & Sync'}
            </button>
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto py-1 scrollbar-none">
            {categories.map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  activeCategory === cat
                    ? 'bg-[var(--accent-color)] text-white'
                    : 'bg-slate-100 dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Symbols List */}
        <div className="mt-3 flex-1 overflow-y-auto space-y-2 pr-1 max-h-80">
          {filtered.map(s => {
            const isAssigned = selectedRobot.assignedSymbols.includes(s.symbol);
            const isSynced = s.syncStatus === 'synced' && s.bid !== null && s.ask !== null;
            const showDiag = expandedDiagnostic === s.symbol;

            return (
              <div
                key={s.symbol}
                className={`rounded-xl transition-all border overflow-hidden ${
                  isAssigned
                    ? 'bg-slate-100 dark:bg-zinc-900 border-[var(--accent-color)] text-[#0F172A] dark:text-white'
                    : 'bg-slate-50 dark:bg-black/40 border-[#E2E8F0] dark:border-white/5 text-slate-700 dark:text-zinc-300 hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                <div
                  onClick={() => toggleRobotSymbol(s.symbol)}
                  className="flex items-center justify-between p-2.5 cursor-pointer gap-2"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                        isAssigned
                          ? 'bg-[var(--accent-color)] border-[var(--accent-color)] text-white'
                          : 'border-slate-300 dark:border-zinc-700'
                      }`}
                    >
                      {isAssigned && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold font-mono text-sm tracking-wide text-[#0F172A] dark:text-white">
                          {s.symbol}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 font-sans">
                          {s.category}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full flex items-center gap-1 ${
                            isSynced
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                          }`}
                        >
                          {isSynced ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              Synced / Good
                            </>
                          ) : (
                            <>
                              <AlertCircle className="w-3 h-3" />
                              Not Synced
                            </>
                          )}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400 block truncate">
                        {s.displayName}
                        {s.normalizedSymbol && s.normalizedSymbol !== s.symbol ? ` · Normalized: ${s.normalizedSymbol}` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right font-mono text-xs">
                      <span
                        className={`block font-bold ${
                          isSynced ? 'text-[#0F172A] dark:text-white' : 'text-slate-400 dark:text-zinc-500 text-[10px]'
                        }`}
                      >
                        {isSynced ? `${formatPrice(s.bid, s.digits)}` : 'No Live Quote'}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-zinc-400 block">
                        {isSynced
                          ? `Spread: ${s.spread ?? 0} pts`
                          : s.syncSource === 'none'
                            ? 'Broker feed required'
                            : 'Syncing...'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setExpandedDiagnostic(prev => (prev === s.symbol ? null : s.symbol));
                      }}
                      title="View sync diagnostics & live tick timestamp"
                      className={`p-1.5 rounded-lg border transition-colors ${
                        showDiag
                          ? 'bg-[var(--accent-color)]/15 border-[var(--accent-color)]/40 text-[var(--accent-color)]'
                          : 'bg-white dark:bg-zinc-900 border-[#E2E8F0] dark:border-white/10 text-slate-500 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white'
                      }`}
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Expandable Diagnostic Tooltip Panel */}
                {showDiag && (
                  <div className="px-3 py-2.5 bg-white/90 dark:bg-zinc-950/90 border-t border-[#E2E8F0] dark:border-white/10 text-[11px] font-mono space-y-1">
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                      <div>
                        <span className="text-slate-500 dark:text-zinc-500">Feed Source: </span>
                        <span className="text-[#0F172A] dark:text-white font-semibold">
                          {s.syncSource === 'tickerall'
                            ? 'TickerAll Broker'
                            : s.syncSource === 'market_feed'
                              ? 'Live Market Feed'
                              : 'None'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-zinc-500">Last Tick: </span>
                        <span className="text-[#0F172A] dark:text-white">{formatTickAge(s.lastTickAt)}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-zinc-500">Bid / Ask: </span>
                        <span className="text-emerald-700 dark:text-emerald-400">
                          {formatPrice(s.bid, s.digits)} / {formatPrice(s.ask, s.digits)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-zinc-500">Lot Limits: </span>
                        <span className="text-[#0F172A] dark:text-white">
                          {s.minLot}–{s.maxLot} (step {s.lotStep})
                        </span>
                      </div>
                    </div>
                    <p className="text-[10px] font-sans text-slate-600 dark:text-zinc-400 pt-1 border-t border-[#E2E8F0] dark:border-white/5">
                      <strong className="text-[#0F172A] dark:text-zinc-200">Status Detail:</strong>{' '}
                      {s.syncReason || (isSynced ? 'Receiving valid live bid/ask quotes.' : 'Disconnected from quote feed.')}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="mt-4 pt-3 border-t border-[#E2E8F0] dark:border-white/10 flex items-center justify-between">
          <span className="text-xs text-slate-600 dark:text-zinc-400">
            Selected for {selectedRobot.displayName}: <strong className="text-[#0F172A] dark:text-white font-mono">{selectedRobot.assignedSymbols.length}</strong>
          </span>

          <button
            type="button"
            onClick={() => setIsSymbolModalOpen(false)}
            className="px-5 py-2 rounded-xl bg-[var(--accent-color)] text-white font-bold text-xs uppercase glow-accent hover:brightness-110"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
