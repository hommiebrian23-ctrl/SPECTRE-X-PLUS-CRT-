import React, { useState } from 'react';
import { useTrading } from '../context/TradingContext.tsx';
import { 
  BarChart3, 
  Download, 
  FileText, 
  Filter, 
  TrendingUp, 
  TrendingDown, 
  Award, 
  ShieldAlert, 
  Calendar,
  Layers
} from 'lucide-react';
import type { TradeRecord } from '../types/index.ts';

type TimeframeFilter = 'today' | 'yesterday' | '7d' | '30d' | 'month' | 'all';

export const ReportsView: React.FC = () => {
  const { tradeHistory, robots, activeAccount, showToast, themeMode } = useTrading();
  const [filter, setFilter] = useState<TimeframeFilter>('all');
  const [robotFilter, setRobotFilter] = useState<string>('all');
  const gridStroke = themeMode === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.09)';

  // Filter history based on selection
  const filteredHistory = tradeHistory.filter(trade => {
    if (robotFilter !== 'all' && trade.robotId !== robotFilter) return false;
    
    const tradeDate = new Date(trade.closeTime);
    const now = new Date();
    if (filter === 'today') {
      return tradeDate.toDateString() === now.toDateString();
    }
    if (filter === 'yesterday') {
      const yesterday = new Date(now);
      yesterday.setDate(now.getDate() - 1);
      return tradeDate.toDateString() === yesterday.toDateString();
    }
    if (filter === '7d') {
      return now.getTime() - tradeDate.getTime() <= 7 * 86400000;
    }
    if (filter === '30d') {
      return now.getTime() - tradeDate.getTime() <= 30 * 86400000;
    }
    if (filter === 'month') {
      return tradeDate.getMonth() === now.getMonth() && tradeDate.getFullYear() === now.getFullYear();
    }
    return true;
  });

  // Calculate statistics strictly from actual MT5 history
  const totalTrades = filteredHistory.length;
  const winTrades = filteredHistory.filter(t => t.profit > 0);
  const lossTrades = filteredHistory.filter(t => t.profit <= 0);
  const winRate = totalTrades > 0 ? Number(((winTrades.length / totalTrades) * 100).toFixed(1)) : 0;
  
  const grossProfit = winTrades.reduce((sum, t) => sum + t.profit, 0);
  const grossLoss = Math.abs(lossTrades.reduce((sum, t) => sum + t.profit, 0));
  const netProfit = Number((grossProfit - grossLoss).toFixed(2));
  const profitFactor = grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(2)) : grossProfit > 0 ? 9.99 : 0;
  const avgWin = winTrades.length > 0 ? Number((grossProfit / winTrades.length).toFixed(2)) : 0;
  const avgLoss = lossTrades.length > 0 ? Number((grossLoss / lossTrades.length).toFixed(2)) : 0;
  const avgRR = avgLoss > 0 ? `1:${(avgWin / avgLoss).toFixed(2)}` : '—';

  // Equity curve data points from real cumulative PnL or real starting balance
  const baseBalance = activeAccount && activeAccount.balance > 0 ? activeAccount.balance - netProfit : 0;
  let runningEquity = baseBalance;
  const equityPoints: { x: number; y: number; equity: number }[] = [{ x: 0, y: baseBalance, equity: baseBalance }];
  
  [...filteredHistory].reverse().forEach((t, idx) => {
    runningEquity += t.profit;
    equityPoints.push({
      x: idx + 1,
      y: runningEquity,
      equity: runningEquity
    });
  });

  const minEquity = Math.min(...equityPoints.map(p => p.equity));
  const maxEquity = Math.max(...equityPoints.map(p => p.equity));
  const rangeEquity = maxEquity - minEquity || 100;

  const svgWidth = 600;
  const svgHeight = 160;
  const svgPoints = equityPoints.map(p => {
    const xNorm = (p.x / (equityPoints.length - 1 || 1)) * (svgWidth - 40) + 20;
    const yNorm = svgHeight - 20 - ((p.equity - minEquity) / rangeEquity) * (svgHeight - 40);
    return `${xNorm},${yNorm}`;
  }).join(' ');

  const downloadCSV = async () => {
    try {
      const res = await fetch('/api/mt5/reports/export-csv');
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'spectre_trade_history.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Exported spectre_trade_history.csv');
    } catch {
      showToast('Failed to export CSV trade records');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="pb-28 pt-2 max-w-5xl mx-auto px-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-[#0F172A] dark:text-white flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-[var(--accent-color)]" />
            Performance &amp; Analytics
          </h1>
          <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
            Verified execution metrics computed directly from MT5 terminal history.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={downloadCSV}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 border border-[#E2E8F0] dark:border-white/10 text-xs font-bold text-[#0F172A] dark:text-white transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[var(--accent-color)]" />
            Export CSV
          </button>
          <button
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 border border-[#E2E8F0] dark:border-white/10 text-xs font-bold text-slate-700 dark:text-zinc-300 transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            PDF / Print
          </button>
        </div>
      </div>

      {/* Timeframe Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#0e1017] p-2 rounded-2xl border border-[#E2E8F0] dark:border-white/10 shadow-sm dark:shadow-none mb-6">
        <div className="flex items-center gap-1 overflow-x-auto py-1">
          {(['all', 'today', 'yesterday', '7d', '30d', 'month'] as TimeframeFilter[]).map(t => (
            <button
              key={t}
              onClick={() => setFilter(t)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold uppercase transition-all whitespace-nowrap ${
                filter === t
                  ? 'bg-[var(--accent-color)] text-white glow-accent'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              {t === 'all' ? 'All Time' : t === '7d' ? 'Last 7 Days' : t === '30d' ? 'Last 30 Days' : t === 'month' ? 'This Month' : t}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 px-1">
          <span className="text-[11px] text-slate-500 dark:text-zinc-500 uppercase font-semibold">Robot:</span>
          <select
            value={robotFilter}
            onChange={(e) => setRobotFilter(e.target.value)}
            className="bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-lg px-2.5 py-1 text-xs text-[#0F172A] dark:text-white outline-none"
          >
            <option value="all">All Robots</option>
            {robots.map(r => (
              <option key={r.id} value={r.id}>{r.displayName}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <div className="cyber-panel rounded-2xl p-4">
          <span className="text-[10px] text-slate-500 dark:text-zinc-400 uppercase font-extrabold tracking-wider block">Net Profit</span>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className={`text-2xl font-black font-mono tabular-nums ${netProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
              {netProfit >= 0 ? '+' : ''}${netProfit.toLocaleString()}
            </span>
          </div>
          <span className="text-[10px] text-slate-500 dark:text-zinc-500 font-mono">Gross: +${grossProfit.toFixed(0)} / -${grossLoss.toFixed(0)}</span>
        </div>

        <div className="cyber-panel rounded-2xl p-4">
          <span className="text-[10px] text-slate-500 dark:text-zinc-400 uppercase font-extrabold tracking-wider block">Win Rate</span>
          <div className="mt-1.5">
            <span className="text-2xl font-black font-mono text-[#0F172A] dark:text-white tabular-nums">{winRate}%</span>
          </div>
          <span className="text-[10px] text-slate-500 dark:text-zinc-500 font-mono">{winTrades.length} Won · {lossTrades.length} Lost</span>
        </div>

        <div className="cyber-panel rounded-2xl p-4">
          <span className="text-[10px] text-slate-500 dark:text-zinc-400 uppercase font-extrabold tracking-wider block">Profit Factor</span>
          <div className="mt-1.5">
            <span className="text-2xl font-black font-mono text-[var(--accent-color)] tabular-nums">{profitFactor}</span>
          </div>
          <span className="text-[10px] text-slate-500 dark:text-zinc-500 font-mono">Trades: {totalTrades}</span>
        </div>

        <div className="cyber-panel rounded-2xl p-4">
          <span className="text-[10px] text-slate-500 dark:text-zinc-400 uppercase font-extrabold tracking-wider block">Avg Win / Loss</span>
          <div className="mt-1.5">
            <span className="text-lg font-bold font-mono text-[#0F172A] dark:text-zinc-200 tabular-nums">
              +${avgWin} / -${avgLoss}
            </span>
          </div>
          <span className="text-[10px] text-slate-500 dark:text-zinc-500 font-mono">Risk/Reward {avgRR}</span>
        </div>
      </div>

      {/* Equity Curve SVG Chart */}
      <div className="cyber-panel rounded-3xl p-5 mb-6">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-white">Equity Growth Curve</h2>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">Account equity trajectory over MT5 executions</p>
          </div>
          <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
            {totalTrades > 0 ? `Net: ${netProfit >= 0 ? '+' : ''}$${netProfit.toLocaleString()}` : 'No trades yet'}
          </span>
        </div>

        <div className="w-full overflow-hidden bg-slate-50 dark:bg-black/40 rounded-2xl p-2 border border-[#E2E8F0] dark:border-white/5">
          {equityPoints.length <= 1 ? (
            <div className="h-44 flex items-center justify-center text-xs text-slate-500 dark:text-zinc-500">
              Equity curve will plot automatically once closed MT5 trades are synced from your terminal.
            </div>
          ) : (
          <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-44">
            <defs>
              <linearGradient id="equityGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent-color)" stopOpacity="0.35" />
                <stop offset="100%" stopColor="var(--accent-color)" stopOpacity="0.0" />
              </linearGradient>
            </defs>
            <line x1="20" y1="30" x2={svgWidth - 20} y2="30" stroke={gridStroke} strokeDasharray="4" />
            <line x1="20" y1="80" x2={svgWidth - 20} y2="80" stroke={gridStroke} strokeDasharray="4" />
            <line x1="20" y1="130" x2={svgWidth - 20} y2="130" stroke={gridStroke} strokeDasharray="4" />

            <polygon
              points={`20,${svgHeight - 20} ${svgPoints} ${svgWidth - 20},${svgHeight - 20}`}
              fill="url(#equityGrad)"
            />

            <polyline
              fill="none"
              stroke="var(--accent-color)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={svgPoints}
            />
          </svg>
          )}
        </div>
      </div>

      {/* Trade History Table */}
      <div className="cyber-panel rounded-3xl p-5">
        <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0] dark:border-white/10 mb-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-white">
            Historical Executions ({filteredHistory.length})
          </h2>
          <span className="text-[11px] text-slate-500 dark:text-zinc-500 font-mono">MetaTrader 5 Orderbook</span>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="text-center py-8 text-slate-500 dark:text-zinc-500 text-xs">
            No trades found matching current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] dark:border-white/10 text-slate-500 dark:text-zinc-400 uppercase font-sans text-[10px] tracking-wider">
                  <th className="py-2.5 px-2">Ticket</th>
                  <th className="py-2.5 px-2">Robot</th>
                  <th className="py-2.5 px-2">Symbol</th>
                  <th className="py-2.5 px-2">Type</th>
                  <th className="py-2.5 px-2">Lots</th>
                  <th className="py-2.5 px-2">Open / Close</th>
                  <th className="py-2.5 px-2">Exit</th>
                  <th className="py-2.5 px-2 text-right">Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-white/5">
                {filteredHistory.map(trade => {
                  const isWin = trade.profit > 0;

                  return (
                    <tr key={trade.ticket} className="hover:bg-slate-50 dark:hover:bg-white/5 transition-colors">
                      <td className="py-2.5 px-2 font-bold text-[#0F172A] dark:text-white">#{trade.ticket}</td>
                      <td className="py-2.5 px-2 text-slate-500 dark:text-zinc-400 font-sans text-[11px] uppercase">
                        {trade.robotId.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 px-2 font-bold text-[#0F172A] dark:text-white">{trade.symbol}</td>
                      <td className={`py-2.5 px-2 font-bold ${trade.type === 'BUY' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                        {trade.type}
                      </td>
                      <td className="py-2.5 px-2 text-slate-700 dark:text-zinc-300">{trade.lots}</td>
                      <td className="py-2.5 px-2 text-slate-500 dark:text-zinc-400 text-[11px]">
                        {trade.openPrice} › {trade.closePrice}
                      </td>
                      <td className="py-2.5 px-2">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-sans font-bold uppercase bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300">
                          {trade.exitReason}
                        </span>
                      </td>
                      <td className={`py-2.5 px-2 text-right font-bold tabular-nums ${isWin ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                        {isWin ? '+' : ''}${trade.profit.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
