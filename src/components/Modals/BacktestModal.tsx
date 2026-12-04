import React, { useState, useEffect, useMemo } from 'react';
import { useTrading } from '../../context/TradingContext.tsx';
import { LotSizeControl } from '../LotSizeControl.tsx';
import {
  X,
  FlaskConical,
  Play,
  Loader2,
  TrendingUp,
  TrendingDown,
  BarChart3,
  Calendar,
  AlertTriangle,
  Database,
} from 'lucide-react';
import type {
  BacktestResult,
  BacktestTimeRange,
  BacktestTimeframe,
  RobotId,
} from '../../types/index.ts';

const RANGE_OPTIONS: Array<{ id: BacktestTimeRange; label: string; short: string }> = [
  { id: 'daily', label: 'Daily', short: '1D' },
  { id: 'weekly', label: 'Weekly', short: '1W' },
  { id: 'monthly', label: 'Monthly', short: '1M' },
  { id: 'multi_month', label: 'Multi-Month', short: '2–9M' },
  { id: 'yearly', label: 'Yearly', short: '1Y' },
  { id: 'custom', label: 'Custom', short: 'Date' },
];

const MULTI_MONTH_CHOICES = [2, 3, 6, 9];
const TIMEFRAMES: BacktestTimeframe[] = ['M1', 'M5', 'M15', 'H1'];

function isoDateDaysAgo(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);
}

function formatShortDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  return new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

interface EquityCurveChartProps {
  result: BacktestResult;
}

const EquityCurveChart: React.FC<EquityCurveChartProps> = ({ result }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const points = result.equityCurve;

  const chartData = useMemo(() => {
    if (!points || points.length === 0) return null;
    const width = 680;
    const height = 210;
    const padLeft = 58;
    const padRight = 16;
    const padTop = 18;
    const padBottom = 26;
    const innerW = width - padLeft - padRight;
    const innerH = height - padTop - padBottom;

    const equities = points.map(p => p.equity);
    let minEq = Math.min(...equities, result.startingBalance);
    let maxEq = Math.max(...equities, result.startingBalance);
    if (Math.abs(maxEq - minEq) < 1) {
      minEq -= 50;
      maxEq += 50;
    } else {
      const margin = (maxEq - minEq) * 0.1;
      minEq -= margin;
      maxEq += margin;
    }

    const xAt = (i: number) =>
      points.length === 1 ? padLeft + innerW / 2 : padLeft + (i / (points.length - 1)) * innerW;
    const yAt = (eq: number) => padTop + ((maxEq - eq) / (maxEq - minEq)) * innerH;

    const coords = points.map((p, i) => ({
      ...p,
      x: xAt(i),
      y: yAt(p.equity),
    }));

    const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const baselineY = yAt(result.startingBalance);
    const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`;

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      innerW,
      innerH,
      minEq,
      maxEq,
      midEq: (minEq + maxEq) / 2,
      baselineY,
      coords,
      linePath,
      areaPath,
    };
  }, [points, result.startingBalance]);

  if (!chartData) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-500 dark:text-zinc-500">
        No equity points recorded for this window.
      </div>
    );
  }

  const isPositive = result.netProfit >= 0;
  const strokeColor = isPositive ? '#10B981' : '#EF4444';
  const activePoint = hoverIdx !== null ? chartData.coords[hoverIdx] : chartData.coords[chartData.coords.length - 1];

  return (
    <div className="relative">
      {/* Live Hover Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[11px] font-mono">
        <span className="text-slate-600 dark:text-zinc-400">
          {hoverIdx !== null && activePoint?.tradeId
            ? `Trade #${activePoint.tradeId} · ${formatShortDate(activePoint.time)}`
            : `Equity Curve (${result.startDate} → ${result.endDate})`}
        </span>
        {activePoint && (
          <div className="flex items-center gap-3">
            <span className="text-[#0F172A] dark:text-white font-bold">
              Equity: ${activePoint.equity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            {activePoint.pnl !== undefined && (
              <span className={activePoint.pnl >= 0 ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-red-600 dark:text-red-400 font-bold'}>
                {activePoint.pnl >= 0 ? '+' : ''}${activePoint.pnl.toFixed(2)}
              </span>
            )}
            <span className="text-amber-600 dark:text-amber-400">
              DD: {activePoint.drawdownPercent.toFixed(2)}%
            </span>
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${chartData.width} ${chartData.height}`}
        className="w-full h-48 sm:h-56 select-none overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="btEquityGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.32" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Horizontal Grid Lines */}
        {[chartData.maxEq, chartData.midEq, chartData.minEq].map((val, idx) => {
          const y =
            chartData.padTop +
            ((chartData.maxEq - val) / (chartData.maxEq - chartData.minEq)) * chartData.innerH;
          return (
            <g key={idx}>
              <line
                x1={chartData.padLeft}
                x2={chartData.width - chartData.padRight}
                y1={y}
                y2={y}
                className="stroke-slate-200 dark:stroke-white/10"
                strokeDasharray="3 3"
              />
              <text
                x={chartData.padLeft - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-500 dark:fill-zinc-400 text-[9px] font-mono"
              >
                ${Math.round(val).toLocaleString()}
              </text>
            </g>
          );
        })}

        {/* Starting Balance Baseline */}
        <line
          x1={chartData.padLeft}
          x2={chartData.width - chartData.padRight}
          y1={chartData.baselineY}
          y2={chartData.baselineY}
          stroke="#94a3b8"
          strokeWidth="1"
          strokeDasharray="5 4"
        />

        {/* Area + Equity Line */}
        <path d={chartData.areaPath} fill="url(#btEquityGrad)" />
        <path
          d={chartData.linePath}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Active Hover Crosshair & Dot */}
        {activePoint && (
          <g>
            <line
              x1={activePoint.x}
              x2={activePoint.x}
              y1={chartData.padTop}
              y2={chartData.padTop + chartData.innerH}
              stroke={strokeColor}
              strokeOpacity="0.45"
              strokeDasharray="3 3"
            />
            <circle
              cx={activePoint.x}
              cy={activePoint.y}
              r="4.5"
              fill={strokeColor}
              className="stroke-white dark:stroke-zinc-950"
              strokeWidth="2"
            />
          </g>
        )}

        {/* X-axis Labels */}
        <text
          x={chartData.padLeft}
          y={chartData.height - 6}
          className="fill-slate-500 dark:fill-zinc-400 text-[9px] font-mono"
        >
          {result.startDate}
        </text>
        <text
          x={chartData.width - chartData.padRight}
          y={chartData.height - 6}
          textAnchor="end"
          className="fill-slate-500 dark:fill-zinc-400 text-[9px] font-mono"
        >
          {result.endDate}
        </text>

        {/* Invisible Hover Capture Slices */}
        {chartData.coords.map((c, idx) => {
          const sliceW = chartData.innerW / Math.max(1, chartData.coords.length);
          return (
            <rect
              key={idx}
              x={c.x - sliceW / 2}
              y={chartData.padTop}
              width={Math.max(4, sliceW)}
              height={chartData.innerH}
              fill="transparent"
              className="cursor-crosshair"
              onMouseEnter={() => setHoverIdx(idx)}
              onClick={() => setHoverIdx(idx)}
            />
          );
        })}
      </svg>
    </div>
  );
};

export const BacktestModal: React.FC = () => {
  const {
    isBacktestModalOpen,
    setIsBacktestModalOpen,
    backtestingRobotId,
    robots,
    symbols,
    activeAccount,
    showToast,
  } = useTrading();

  const [selectedRobotId, setSelectedRobotId] = useState<RobotId>('crt_ai');
  const [symbol, setSymbol] = useState<string>('XAUUSD');
  const [timeframe, setTimeframe] = useState<BacktestTimeframe>('M15');
  const [rangePreset, setRangePreset] = useState<BacktestTimeRange>('monthly');
  const [months, setMonths] = useState<number>(3);
  const [startDate, setStartDate] = useState<string>(isoDateDaysAgo(30));
  const [endDate, setEndDate] = useState<string>(isoDateDaysAgo(0));
  const [startingBalance, setStartingBalance] = useState<number>(10000);
  const [lotType, setLotType] = useState<'fixed' | 'risk_percent'>('fixed');
  const [fixedLot, setFixedLot] = useState<number>(0.1);
  const [riskPercent, setRiskPercent] = useState<number>(1.0);

  const [isRunning, setIsRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<BacktestResult | null>(null);

  const activeRobot = robots.find(r => r.id === selectedRobotId) || robots[0];

  // Sync defaults when modal opens or robot switches
  useEffect(() => {
    if (!isBacktestModalOpen) return;
    const nextId = backtestingRobotId || robots[0]?.id || 'crt_ai';
    setSelectedRobotId(nextId);
  }, [isBacktestModalOpen, backtestingRobotId, robots]);

  useEffect(() => {
    if (!isBacktestModalOpen || !activeRobot) return;
    const defaultSym = activeRobot.assignedSymbols[0] || symbols[0]?.symbol || 'XAUUSD';
    setSymbol(defaultSym);
    setLotType(activeRobot.settings.lotType);
    setFixedLot(Number(activeRobot.settings.fixedLot || 0.1));
    setRiskPercent(Number(activeRobot.settings.riskPercent || 1.0));
    if (activeAccount && activeAccount.balance > 0) {
      setStartingBalance(Math.round(activeAccount.balance));
    }
    setResult(null);
    setErrorMsg(null);
  }, [selectedRobotId, isBacktestModalOpen]);

  if (!isBacktestModalOpen || !activeRobot) return null;

  const availableSymbols = Array.from(
    new Set([
      ...activeRobot.assignedSymbols,
      ...symbols.map(s => s.symbol),
    ])
  );

  const runBacktest = async () => {
    setIsRunning(true);
    setErrorMsg(null);
    try {
      if (rangePreset === 'custom' && startDate > endDate) {
        setErrorMsg('Start date must be before or equal to end date.');
        setIsRunning(false);
        return;
      }

      const res = await fetch('/api/backtest/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          robotId: activeRobot.id,
          symbol,
          timeframe,
          rangePreset,
          months: rangePreset === 'multi_month' ? months : undefined,
          startDate: rangePreset === 'custom' ? startDate : undefined,
          endDate: rangePreset === 'custom' ? endDate : undefined,
          startingBalance,
          lotType,
          fixedLot,
          riskPercent,
          settings: activeRobot.settings,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.result) {
        setErrorMsg(data.error || 'Backtest failed to run.');
      } else {
        setResult(data.result as BacktestResult);
        showToast(`Backtest complete: ${data.result.totalTrades} trades (${data.result.winRate}% WR)`);
      }
    } catch {
      setErrorMsg('Unable to reach server to run backtest.');
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/65 dark:bg-black/85 backdrop-blur-md">
      <div className="cyber-panel rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl border-[#E2E8F0] dark:border-white/20 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E2E8F0] dark:border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--accent-color)]/15 border border-[var(--accent-color)]/40 flex items-center justify-center text-[var(--accent-color)] shrink-0">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-black uppercase tracking-tight text-[#0F172A] dark:text-white truncate">
                Strategy Backtesting Studio
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400 truncate">
                Simulate {activeRobot.strategy} with exact SL/TP, Break-Even, Trailing Stop & Daily Risk limits
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsBacktestModalOpen(false)}
            className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Robot Switcher Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-[#E2E8F0] dark:border-white/10 bg-slate-50/70 dark:bg-zinc-950/40 flex items-center gap-2 overflow-x-auto scrollbar-none">
          {robots.map(r => {
            const active = r.id === activeRobot.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRobotId(r.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wide whitespace-nowrap transition-all border ${
                  active
                    ? 'bg-[var(--accent-color)] text-white border-[var(--accent-color)] glow-accent-subtle'
                    : 'bg-white dark:bg-zinc-900 border-[#E2E8F0] dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {r.id === 'crt_ai' ? 'CRT (Candle Range)' : r.id === 'straddle_ai' ? 'SPECTRE STRADDLE' : 'EMA TREND SCALPER'}
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Configuration Grid */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900/60 border border-[#E2E8F0] dark:border-white/10 space-y-4">
            {/* Time Range Selector */}
            <div>
              <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-1.5 mb-2">
                <Calendar className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                Backtest Time Range
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {RANGE_OPTIONS.map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRangePreset(opt.id)}
                    className={`py-2 px-2 rounded-xl text-xs font-bold transition-all border ${
                      rangePreset === opt.id
                        ? 'bg-[var(--accent-color)] border-[var(--accent-color)] text-white shadow-sm'
                        : 'bg-white dark:bg-zinc-950 border-[#E2E8F0] dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:border-[var(--accent-color)]/50'
                    }`}
                  >
                    <span className="block">{opt.label}</span>
                    <span className="text-[9px] font-mono opacity-75">{opt.short}</span>
                  </button>
                ))}
              </div>

              {rangePreset === 'multi_month' && (
                <div className="mt-2.5 flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-400">Window Length:</span>
                  {MULTI_MONTH_CHOICES.map(m => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMonths(m)}
                      className={`px-3 py-1 rounded-lg text-xs font-mono font-bold border transition-colors ${
                        months === m
                          ? 'bg-emerald-500 text-black border-emerald-500'
                          : 'bg-white dark:bg-zinc-950 border-[#E2E8F0] dark:border-white/10 text-slate-700 dark:text-zinc-300'
                      }`}
                    >
                      {m} Months
                    </button>
                  ))}
                </div>
              )}

              {rangePreset === 'custom' && (
                <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="text-[10px] text-slate-500 dark:text-zinc-400 uppercase font-bold block mb-1">Start Date</label>
                    <input
                      type="date"
                      value={startDate}
                      max={endDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full bg-white dark:bg-zinc-950 border border-[#E2E8F0] dark:border-white/15 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 dark:text-zinc-400 uppercase font-bold block mb-1">End Date</label>
                    <input
                      type="date"
                      value={endDate}
                      min={startDate}
                      max={isoDateDaysAgo(0)}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full bg-white dark:bg-zinc-950 border border-[#E2E8F0] dark:border-white/15 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Instrument, Timeframe, Starting Balance */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-[10px] text-slate-500 dark:text-zinc-400 uppercase font-bold block mb-1">Symbol</label>
                <select
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value)}
                  className="w-full bg-white dark:bg-zinc-950 border border-[#E2E8F0] dark:border-white/15 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono font-bold outline-none focus:border-[var(--accent-color)]"
                >
                  {availableSymbols.map(sym => {
                    const meta = symbols.find(s => s.symbol === sym);
                    const synced = meta?.syncStatus === 'synced' && meta?.bid !== null;
                    return (
                      <option key={sym} value={sym}>
                        {sym} {synced ? `(Live ${meta?.bid})` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="text-[10px] text-slate-500 dark:text-zinc-400 uppercase font-bold block mb-1">Timeframe</label>
                <div className="grid grid-cols-4 gap-1">
                  {TIMEFRAMES.map(tf => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => setTimeframe(tf)}
                      className={`py-2 rounded-xl font-mono text-xs font-bold border transition-colors ${
                        timeframe === tf
                          ? 'bg-[var(--accent-color)] border-[var(--accent-color)] text-white'
                          : 'bg-white dark:bg-zinc-950 border-[#E2E8F0] dark:border-white/15 text-slate-700 dark:text-zinc-300'
                      }`}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[10px] text-slate-500 dark:text-zinc-400 uppercase font-bold block mb-1">Starting Balance ($)</label>
                <input
                  type="number"
                  min="100"
                  max="10000000"
                  step="100"
                  value={startingBalance}
                  onChange={(e) => setStartingBalance(Math.max(100, parseFloat(e.target.value) || 1000))}
                  className="w-full bg-white dark:bg-zinc-950 border border-[#E2E8F0] dark:border-white/15 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono font-bold outline-none focus:border-[var(--accent-color)]"
                />
              </div>
            </div>

            {/* Position Sizing & Run CTA */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-3">
                <label className="text-[10px] text-slate-500 dark:text-zinc-400 uppercase font-bold block mb-1">Sizing Mode</label>
                <select
                  value={lotType}
                  onChange={(e) => setLotType(e.target.value === 'risk_percent' ? 'risk_percent' : 'fixed')}
                  className="w-full bg-white dark:bg-zinc-950 border border-[#E2E8F0] dark:border-white/15 rounded-xl px-3 py-2 text-xs text-[#0F172A] dark:text-white outline-none"
                >
                  <option value="fixed">Fixed Lot</option>
                  <option value="risk_percent">Risk % Equity</option>
                </select>
              </div>

              <div className="sm:col-span-6">
                {lotType === 'fixed' ? (
                  <LotSizeControl
                    compact
                    value={fixedLot}
                    label="Backtest Lot Size"
                    onChange={(val) => setFixedLot(val)}
                  />
                ) : (
                  <div>
                    <label className="text-[10px] text-slate-500 dark:text-zinc-400 uppercase font-bold block mb-1">Risk Per Trade (%)</label>
                    <input
                      type="number"
                      min="0.1"
                      max="10"
                      step="0.1"
                      value={riskPercent}
                      onChange={(e) => setRiskPercent(Math.min(10, Math.max(0.1, parseFloat(e.target.value) || 1)))}
                      className="w-full bg-white dark:bg-zinc-950 border border-[#E2E8F0] dark:border-white/15 rounded-xl px-3 py-2 text-sm font-mono font-bold text-[#0F172A] dark:text-white outline-none focus:border-[var(--accent-color)]"
                    />
                  </div>
                )}
              </div>

              <div className="sm:col-span-3">
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => void runBacktest()}
                  className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent-color)] text-white font-black text-xs uppercase tracking-wider glow-accent hover:brightness-110 disabled:opacity-60 flex items-center justify-center gap-2 transition-all"
                >
                  {isRunning ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Testing...
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-white" />
                      Run Backtest
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-200 dark:border-red-500/40 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Backtest Results */}
          {!result && !isRunning && (
            <div className="py-10 text-center rounded-2xl border border-dashed border-[#E2E8F0] dark:border-white/15 bg-slate-50/50 dark:bg-zinc-950/30 px-4">
              <BarChart3 className="w-10 h-10 mx-auto text-slate-400 dark:text-zinc-600 mb-2" />
              <p className="text-sm font-bold text-[#0F172A] dark:text-white">
                Ready to Backtest {activeRobot.displayName}
              </p>
              <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto mt-1">
                Choose a Daily, Weekly, Monthly, Multi-Month (2M–9M), Yearly, or Custom date window above and click <strong>Run Backtest</strong> to evaluate win rate, profit factor, drawdown, equity curve, and simulated trades.
              </p>
            </div>
          )}

          {result && (
            <div className="space-y-4">
              {/* Data Source & Scope Banner */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-zinc-900/90 border border-[#E2E8F0] dark:border-white/10 text-[11px]">
                <span className="flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-zinc-200">
                  <Database className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                  {result.dataSourceLabel}
                </span>
                <span className="font-mono text-slate-600 dark:text-zinc-400">
                  {result.symbol} · {result.timeframe} · {result.rangeLabel} · {result.candleCount} bars
                </span>
              </div>

              {/* KPI Metric Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                <div className="p-3 rounded-2xl bg-white dark:bg-[#0e1017] border border-[#E2E8F0] dark:border-white/10">
                  <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-zinc-400 block">Net Profit</span>
                  <span className={`text-base font-mono font-black block mt-0.5 ${result.netProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                    {result.netProfit >= 0 ? '+' : ''}${result.netProfit.toFixed(2)}
                  </span>
                  <span className={`text-[10px] font-mono ${result.netProfitPercent >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                    {result.netProfitPercent >= 0 ? '+' : ''}{result.netProfitPercent}%
                  </span>
                </div>

                <div className="p-3 rounded-2xl bg-white dark:bg-[#0e1017] border border-[#E2E8F0] dark:border-white/10">
                  <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-zinc-400 block">Win Rate</span>
                  <span className="text-base font-mono font-black text-[#0F172A] dark:text-white block mt-0.5">
                    {result.winRate}%
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 dark:text-zinc-400">
                    {result.winningTrades}W / {result.losingTrades}L
                  </span>
                </div>

                <div className="p-3 rounded-2xl bg-white dark:bg-[#0e1017] border border-[#E2E8F0] dark:border-white/10">
                  <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-zinc-400 block">Profit Factor</span>
                  <span className="text-base font-mono font-black text-[#0F172A] dark:text-white block mt-0.5">
                    {result.profitFactor.toFixed(2)}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 dark:text-zinc-400">
                    GP ${Math.round(result.grossProfit)}
                  </span>
                </div>

                <div className="p-3 rounded-2xl bg-white dark:bg-[#0e1017] border border-[#E2E8F0] dark:border-white/10">
                  <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-zinc-400 block">Total Trades</span>
                  <span className="text-base font-mono font-black text-[#0F172A] dark:text-white block mt-0.5">
                    {result.totalTrades}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 dark:text-zinc-400">
                    {result.lotType === 'fixed' ? `${result.fixedLot} Lot` : `${result.riskPercent}% Risk`}
                  </span>
                </div>

                <div className="p-3 rounded-2xl bg-white dark:bg-[#0e1017] border border-[#E2E8F0] dark:border-white/10">
                  <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-zinc-400 block">Max Drawdown</span>
                  <span className="text-base font-mono font-black text-amber-600 dark:text-amber-400 block mt-0.5">
                    {result.maxDrawdownPercent}%
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 dark:text-zinc-400">
                    -${result.maxDrawdownAmount.toFixed(2)}
                  </span>
                </div>

                <div className="p-3 rounded-2xl bg-white dark:bg-[#0e1017] border border-[#E2E8F0] dark:border-white/10">
                  <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-zinc-400 block">Avg Win / Loss</span>
                  <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 block mt-1">
                    +${result.avgWin.toFixed(2)}
                  </span>
                  <span className="text-xs font-mono font-bold text-red-600 dark:text-red-400 block">
                    -${result.avgLoss.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Equity Curve Panel */}
              <div className="p-4 rounded-2xl bg-white dark:bg-[#0e1017] border border-[#E2E8F0] dark:border-white/10">
                <EquityCurveChart result={result} />
              </div>

              {/* Simulated Trades Table */}
              <div className="rounded-2xl bg-white dark:bg-[#0e1017] border border-[#E2E8F0] dark:border-white/10 overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[#E2E8F0] dark:border-white/10 flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-white">
                    Simulated Trades Log ({result.trades.length})
                  </h3>
                  <span className="text-[10px] font-mono text-slate-500 dark:text-zinc-400">
                    Ending Balance: ${result.endingBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>

                {result.trades.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-zinc-400">
                    No setups met all strict strategy + risk criteria in this range. Try a wider date window (e.g. Monthly or Multi-Month) or adjust timeframe.
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-64 overflow-y-auto">
                    <table className="w-full text-left text-xs font-mono">
                      <thead className="sticky top-0 bg-slate-100 dark:bg-zinc-900 text-[10px] uppercase text-slate-500 dark:text-zinc-400 border-b border-[#E2E8F0] dark:border-white/10">
                        <tr>
                          <th className="px-3 py-2">#</th>
                          <th className="px-3 py-2">Side</th>
                          <th className="px-3 py-2">Lots</th>
                          <th className="px-3 py-2">Entry → Exit</th>
                          <th className="px-3 py-2">SL / TP</th>
                          <th className="px-3 py-2">Exit</th>
                          <th className="px-3 py-2 text-right">PnL</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0] dark:divide-white/5">
                        {result.trades.map(t => (
                          <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-white/5">
                            <td className="px-3 py-2 text-slate-500 dark:text-zinc-400">{t.id}</td>
                            <td className="px-3 py-2">
                              <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                t.side === 'BUY'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                  : 'bg-red-500/15 text-red-700 dark:text-red-400'
                              }`}>
                                {t.side === 'BUY' ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                                {t.side}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-[#0F172A] dark:text-zinc-200">{t.lots.toFixed(2)}</td>
                            <td className="px-3 py-2">
                              <div className="text-[#0F172A] dark:text-zinc-200">
                                {t.entryPrice} → {t.exitPrice}
                              </div>
                              <div className="text-[10px] font-sans text-slate-500 dark:text-zinc-400 truncate max-w-[230px]" title={t.signalReason}>
                                {t.signalReason}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-[11px] text-slate-600 dark:text-zinc-400">
                              <div>SL {t.stopLoss}</div>
                              <div>TP {t.takeProfit}</div>
                            </td>
                            <td className="px-3 py-2">
                              <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                                t.exitReason === 'TP'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                  : t.exitReason === 'SL'
                                    ? 'bg-red-500/15 text-red-700 dark:text-red-400'
                                    : 'bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300'
                              }`}>
                                {t.exitReason}
                              </span>
                            </td>
                            <td className={`px-3 py-2 text-right font-bold ${t.pnl >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                              <div>{t.pnl >= 0 ? '+' : ''}${t.pnl.toFixed(2)}</div>
                              <div className="text-[10px] opacity-80">{t.pnlPercent >= 0 ? '+' : ''}{t.pnlPercent}%</div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
