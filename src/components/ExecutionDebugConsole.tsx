import React, { useMemo, useState } from 'react';
import { useTrading } from '../context/TradingContext.tsx';
import type { ExecutionDebugTag } from '../types/index.ts';
import {
  Terminal,
  ChevronDown,
  ChevronUp,
  Trash2,
  Zap,
  Layers,
  CheckCircle2,
  XCircle,
  Loader2,
  Radio,
} from 'lucide-react';

interface ExecutionDebugConsoleProps {
  defaultExpanded?: boolean;
}

const TAG_FILTERS: Array<'ALL' | ExecutionDebugTag> = [
  'ALL',
  'TICK',
  'STRATEGY',
  'API REQUEST',
  'API RESPONSE',
  'RISK',
];

export const ExecutionDebugConsole: React.FC<ExecutionDebugConsoleProps> = ({
  defaultExpanded = false,
}) => {
  const {
    debugEvents,
    clearDebugEvents,
    sendTestOrder,
    symbols,
    hasVerifiedAccount,
    activeAccount,
  } = useTrading();

  const [expanded, setExpanded] = useState<boolean>(defaultExpanded);
  const [activeFilter, setActiveFilter] = useState<'ALL' | ExecutionDebugTag>('ALL');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('XAUUSD');
  const [runningMode, setRunningMode] = useState<'market_buy' | 'limit_order' | null>(null);
  const [lastFeedback, setLastFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const syncedSymbols = useMemo(() => {
    const valid = symbols.filter(s => s.syncStatus === 'synced' && s.bid !== null);
    return valid.length > 0 ? valid : symbols;
  }, [symbols]);

  const effectiveSymbol = useMemo(() => {
    const exists = syncedSymbols.some(s => s.symbol === selectedSymbol);
    if (exists) return selectedSymbol;
    return syncedSymbols[0]?.symbol || 'XAUUSD';
  }, [syncedSymbols, selectedSymbol]);

  const filteredEvents = useMemo(() => {
    if (activeFilter === 'ALL') return debugEvents;
    return debugEvents.filter(e => e.tag === activeFilter);
  }, [debugEvents, activeFilter]);

  const handleTestOrder = async (mode: 'market_buy' | 'limit_order') => {
    setRunningMode(mode);
    setExpanded(true);
    setLastFeedback(null);
    const res = await sendTestOrder(mode, effectiveSymbol, 0.01);
    setRunningMode(null);
    if (res.ok) {
      setLastFeedback({
        ok: true,
        text:
          mode === 'market_buy'
            ? `Market Buy 0.01 ${effectiveSymbol} executed (#${res.ticket || res.orderId || 'OK'})`
            : `Limit Order 0.01 ${effectiveSymbol} placed (#${res.ticket || res.orderId || 'OK'})`,
      });
    } else {
      setLastFeedback({
        ok: false,
        text: res.error || 'Broker rejected test order — inspect [API RESPONSE] below.',
      });
    }
  };

  const getTagStyle = (tag: ExecutionDebugTag, status?: string) => {
    if (status === 'error') {
      return 'bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30';
    }
    switch (tag) {
      case 'TICK':
        return 'bg-slate-200/80 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border-slate-300 dark:border-white/10';
      case 'STRATEGY':
        return 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30';
      case 'API REQUEST':
        return 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30';
      case 'API RESPONSE':
        return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
      case 'RISK':
        return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
      default:
        return 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30';
    }
  };

  return (
    <div className="bg-white dark:bg-[#0b0d13] border border-[#E2E8F0] dark:border-white/10 rounded-2xl shadow-md shadow-slate-900/5 dark:shadow-xl overflow-hidden">
      {/* Collapsible Header */}
      <button
        type="button"
        onClick={() => setExpanded(prev => !prev)}
        className="w-full px-4 py-3 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors text-left"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Terminal className="w-4 h-4 text-[var(--accent-color)] shrink-0" />
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-white truncate">
            Execution Debug Console &amp; Order Diagnostics
          </span>
          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 border border-[#E2E8F0] dark:border-white/10 text-[10px] font-mono font-bold text-slate-600 dark:text-zinc-300 shrink-0">
            {debugEvents.length}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`hidden sm:inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded border ${
              hasVerifiedAccount
                ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30'
                : 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/30'
            }`}
          >
            <Radio className="w-3 h-3" />
            {hasVerifiedAccount && activeAccount ? `#${activeAccount.login} READY` : 'CONNECT ACCOUNT'}
          </span>
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
          )}
        </div>
      </button>

      {/* Demo Testing Diagnostic Bar — Always 1-Click Accessible */}
      <div className="px-4 py-2.5 border-t border-[#E2E8F0] dark:border-white/10 bg-slate-50/80 dark:bg-[#0e1118] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Demo Order Test:
          </span>
          <select
            aria-label="Test order symbol"
            value={effectiveSymbol}
            onChange={e => setSelectedSymbol(e.target.value)}
            className="bg-white dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-lg px-2 py-1 text-xs font-mono font-bold text-[#0F172A] dark:text-white outline-none focus:border-[var(--accent-color)]"
          >
            {syncedSymbols.map(s => (
              <option key={s.symbol} value={s.symbol}>
                {s.symbol} {s.bid !== null ? `(${s.bid})` : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={runningMode !== null}
            onClick={() => handleTestOrder('market_buy')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-bold uppercase tracking-wide transition-colors shadow-sm"
          >
            {runningMode === 'market_buy' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Zap className="w-3.5 h-3.5" />
            )}
            Test Market Buy (0.01)
          </button>

          <button
            type="button"
            disabled={runningMode !== null}
            onClick={() => handleTestOrder('limit_order')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-[11px] font-bold uppercase tracking-wide transition-colors shadow-sm"
          >
            {runningMode === 'limit_order' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Layers className="w-3.5 h-3.5" />
            )}
            Test Limit Order (0.01)
          </button>
        </div>
      </div>

      {/* Instant Feedback Strip after a Test Order */}
      {lastFeedback && (
        <div
          className={`px-4 py-2 border-t text-xs flex items-center gap-2 ${
            lastFeedback.ok
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-500/30 text-red-800 dark:text-red-300'
          }`}
        >
          {lastFeedback.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <XCircle className="w-4 h-4 shrink-0" />
          )}
          <span className="font-mono text-[11px] break-words">{lastFeedback.text}</span>
        </div>
      )}

      {/* Expanded Real-Time Debug Feed */}
      {expanded && (
        <div className="border-t border-[#E2E8F0] dark:border-white/10">
          {/* Filter Bar */}
          <div className="px-3 py-2 bg-slate-50/50 dark:bg-black/40 border-b border-[#E2E8F0] dark:border-white/5 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1 flex-wrap">
              {TAG_FILTERS.map(tag => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setActiveFilter(tag)}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase border transition-colors ${
                    activeFilter === tag
                      ? 'bg-[var(--accent-color)] text-white border-[var(--accent-color)]'
                      : 'bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 border-[#E2E8F0] dark:border-white/10 hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void clearDebugEvents()}
              className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold text-slate-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-200/70 dark:hover:bg-white/5 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
              Clear
            </button>
          </div>

          {/* Monospace Log Stream */}
          <div className="p-3 space-y-2 font-mono text-[11px] max-h-72 overflow-y-auto bg-slate-50/40 dark:bg-[#07090e]">
            {filteredEvents.length === 0 ? (
              <div className="py-6 text-center text-slate-500 dark:text-zinc-500">
                No {activeFilter === 'ALL' ? '' : `[${activeFilter}] `}events yet. Start a robot or click Test Market Buy / Test Limit Order to trace live payloads.
              </div>
            ) : (
              filteredEvents.slice(0, 80).map(ev => (
                <div
                  key={ev.id}
                  className="p-2 rounded-lg bg-white dark:bg-[#0d1018] border border-[#E2E8F0] dark:border-white/5 space-y-1"
                >
                  <div className="flex items-start gap-2 flex-wrap">
                    <span className="text-[10px] text-slate-400 dark:text-zinc-500 shrink-0">
                      {ev.timestamp}
                    </span>
                    <span
                      className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded border shrink-0 ${getTagStyle(
                        ev.tag,
                        ev.status
                      )}`}
                    >
                      [{ev.tag}]
                    </span>
                    {ev.symbol && (
                      <span className="text-[10px] font-bold text-[#0F172A] dark:text-zinc-200 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 shrink-0">
                        {ev.symbol}
                      </span>
                    )}
                    <span className="text-slate-800 dark:text-zinc-200 break-words flex-1 min-w-[160px]">
                      {ev.message}
                    </span>
                  </div>

                  {ev.payload !== undefined && (
                    <pre className="mt-1 p-2 rounded bg-slate-100 dark:bg-black/60 border border-[#E2E8F0] dark:border-white/10 text-[10px] text-slate-700 dark:text-emerald-300/90 overflow-x-auto whitespace-pre-wrap break-all">
                      {typeof ev.payload === 'string'
                        ? ev.payload
                        : JSON.stringify(ev.payload, null, 2)}
                    </pre>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
