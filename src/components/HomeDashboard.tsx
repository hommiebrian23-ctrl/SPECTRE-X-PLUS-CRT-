import React, { useState } from 'react';
import { useTrading } from '../context/TradingContext.tsx';
import { 
  Trash2, 
  Play, 
  Pause, 
  TrendingUp, 
  Plus, 
  CheckCircle, 
  Terminal, 
  ShieldCheck, 
  ArrowUpRight, 
  Sparkles,
  Layers,
  ChevronRight,
  Radio,
  Sliders,
  DollarSign
} from 'lucide-react';

export const HomeDashboard: React.FC = () => {
  const {
    user,
    activeAccount,
    selectedRobot,
    setSelectedRobotId,
    robots,
    toggleRobotStatus,
    setIsSymbolModalOpen,
    setIsDeleteRobotModalOpen,
    setIsAddAccountModalOpen,
    openRobotSettings,
    setIsChartScannerModalOpen,
    riskSettings,
    positions,
    logs,
    setActiveTab,
  } = useTrading();

  const isRobotRunning = selectedRobot.status === 'running';

  // Calculate live daily target progress percentage
  const targetPercent = Math.min(100, Math.max(0, (riskSettings.todayProfit / (riskSettings.maxDailyProfitTarget || 1000)) * 100));
  const drawdownPercent = activeAccount ? Math.min(100, Math.max(0, (riskSettings.todayLoss / (riskSettings.maxDailyLossAmount || 750)) * 100)) : 0;

  return (
    <div className="relative pb-24 pt-2 max-w-xl mx-auto px-4">
      {/* Background radial glow */}
      <div 
        className="absolute top-12 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full blur-[100px] pointer-events-none -z-10 opacity-40 transition-colors duration-500"
        style={{ backgroundColor: 'var(--accent-color)' }}
      />

      {/* Hero Centerpiece: Circular Avatar & Robot Identification */}
      <div className="flex flex-col items-center text-center mt-2 mb-6">
        {/* Glowing Robot Avatar Frame */}
        <div className="relative group cursor-pointer" onClick={() => openRobotSettings(selectedRobot.id)}>
          {/* Outer Pulsating Ring */}
          <div 
            className={`absolute -inset-1.5 rounded-full blur-md opacity-70 transition-all duration-700 ${
              isRobotRunning ? 'animate-pulse' : 'opacity-20'
            }`}
            style={{ backgroundColor: 'var(--accent-color)' }}
          />

          {/* Avatar Container with High-Res Cyborg Artwork */}
          <div className="relative w-44 h-44 sm:w-48 sm:h-48 rounded-full p-1 bg-black border-2 border-[var(--accent-color)] glow-accent shadow-2xl overflow-hidden flex items-center justify-center">
            <img
              src={selectedRobot.avatar || '/assets/aistudio/image_20261024-170351__9325d73b.png'}
              alt={selectedRobot.displayName}
              className="w-full h-full object-cover rounded-full scale-105 group-hover:scale-110 transition-transform duration-500"
              referrerPolicy="no-referrer"
            />
            {/* Live radar overlay sweep when active */}
            {isRobotRunning && (
              <div className="absolute inset-0 rounded-full bg-gradient-to-t from-[var(--accent-color)]/25 via-transparent to-transparent pointer-events-none" />
            )}
          </div>

          {/* Quick status badge */}
          <div className="absolute bottom-1 right-2 bg-black/90 border border-white/20 rounded-full px-2.5 py-0.5 flex items-center gap-1.5 shadow-lg">
            <span className={`w-2 h-2 rounded-full ${isRobotRunning ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
            <span className="text-[10px] font-mono font-bold tracking-wider text-white uppercase">
              {selectedRobot.status}
            </span>
          </div>
        </div>

        {/* Robot Identity Prose */}
        <div className="mt-4">
          <p className="text-xs uppercase tracking-widest text-zinc-400 font-medium">Your Trading With</p>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white uppercase mt-0.5 glow-text">
            {selectedRobot.displayName}
          </h1>
          <p className="text-[11px] text-zinc-400 max-w-xs mx-auto mt-0.5">{selectedRobot.tagline}</p>

          {/* Powered by Pill */}
          <div className="inline-flex items-center gap-1.5 mt-2.5 px-4 py-1 rounded-full bg-black/80 border border-[var(--accent-color)]/50 glow-border">
            <span className="text-xs text-zinc-300">Powered By</span>
            <span className="text-xs font-black tracking-wider text-[var(--accent-color)] uppercase">EA Merge</span>
          </div>
        </div>
      </div>

      {/* The 3 Iconic Action Buttons Container (Reference Image 2) */}
      <div className="bg-[#10131a]/90 backdrop-blur-xl border border-white/10 rounded-full p-2.5 shadow-xl max-w-sm mx-auto mb-6 flex items-center justify-between">
        {/* Button 1: DELETE */}
        <button
          onClick={() => setIsDeleteRobotModalOpen(true)}
          className="group flex flex-col items-center justify-center gap-1 w-20 py-2 rounded-full hover:bg-white/5 active:scale-95 transition-all"
        >
          <div className="w-11 h-11 rounded-full bg-[var(--accent-color)] flex items-center justify-center text-white shadow-md shadow-red-900/30 group-hover:scale-105 transition-transform">
            <Trash2 className="w-5 h-5" />
          </div>
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-white">DELETE</span>
        </button>

        {/* Button 2: START / STOP (Central Primary Action) */}
        <button
          onClick={() => toggleRobotStatus(selectedRobot.id, isRobotRunning ? 'paused' : 'running')}
          className="group flex flex-col items-center justify-center gap-1 w-24 py-1.5 rounded-full hover:bg-white/5 active:scale-95 transition-all"
        >
          <div 
            className="w-14 h-14 rounded-full bg-[var(--accent-color)] flex items-center justify-center text-white glow-accent shadow-2xl group-hover:scale-105 transition-transform"
          >
            {isRobotRunning ? (
              <Pause className="w-7 h-7 fill-white" />
            ) : (
              <Play className="w-7 h-7 fill-white translate-x-0.5" />
            )}
          </div>
          <span className="text-[11px] font-black uppercase tracking-wider text-white">
            {isRobotRunning ? 'PAUSE' : 'START'}
          </span>
        </button>

        {/* Button 3: SYMBOLS */}
        <button
          onClick={() => setIsSymbolModalOpen(true)}
          className="group flex flex-col items-center justify-center gap-1 w-20 py-2 rounded-full hover:bg-white/5 active:scale-95 transition-all"
        >
          <div className="w-11 h-11 rounded-full bg-[var(--accent-color)] flex items-center justify-center text-white shadow-md shadow-red-900/30 group-hover:scale-105 transition-transform">
            <TrendingUp className="w-5 h-5" />
          </div>
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-white">SYMBOLS</span>
        </button>
      </div>

      {/* Financial Telemetry Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-6">
        {/* Balance */}
        <div className="bg-[#0e1017]/90 border border-white/5 rounded-2xl p-3 flex flex-col justify-between">
          <span className="text-[10px] uppercase font-bold tracking-wider text-zinc-400">Balance</span>
          <div className="mt-1">
            <span className="text-lg font-mono font-bold text-white tracking-tight tabular-nums">
              ${activeAccount?.balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0.00'}
            </span>
          </div>
          <span className="text-[10px] text-zinc-500">{activeAccount?.currency || 'USD'}</span>
        </div>

        {/* Equity */}
        <div className="bg-[#0e1017]/90 border border-white/5 rounded-2xl p-3 flex flex-col justify-between">
          <span className="text-[10px] uppercase font-bold tracking-wider text-zinc-400">Current Equity</span>
          <div className="mt-1">
            <span className="text-lg font-mono font-bold text-white tracking-tight tabular-nums">
              ${activeAccount?.equity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) || '0.00'}
            </span>
          </div>
          <span className="text-[10px] text-emerald-400 font-mono">
            {activeAccount && activeAccount.profit >= 0 ? '+' : ''}${activeAccount?.profit.toFixed(2) || '0.00'} Floating
          </span>
        </div>

        {/* Today's Profit */}
        <div className="bg-[#0e1017]/90 border border-white/5 rounded-2xl p-3 flex flex-col justify-between">
          <span className="text-[10px] uppercase font-bold tracking-wider text-zinc-400">Today's Profit</span>
          <div className="mt-1">
            <span className="text-lg font-mono font-bold text-emerald-400 tracking-tight tabular-nums">
              +${riskSettings.todayProfit.toFixed(2)}
            </span>
          </div>
          <div className="w-full bg-zinc-800 rounded-full h-1.5 mt-1 overflow-hidden">
            <div 
              className="bg-emerald-400 h-full rounded-full transition-all duration-500" 
              style={{ width: `${targetPercent}%` }} 
            />
          </div>
        </div>

        {/* Daily Drawdown */}
        <div className="bg-[#0e1017]/90 border border-white/5 rounded-2xl p-3 flex flex-col justify-between">
          <span className="text-[10px] uppercase font-bold tracking-wider text-zinc-400">Daily DD Limit</span>
          <div className="mt-1">
            <span className="text-lg font-mono font-bold text-zinc-200 tracking-tight tabular-nums">
              ${riskSettings.todayLoss.toFixed(2)}
            </span>
          </div>
          <span className="text-[10px] text-zinc-400">
            Max ${riskSettings.maxDailyLossAmount} ({riskSettings.maxDailyDrawdownPercent}%)
          </span>
        </div>
      </div>

      {/* Connected Robots Section (Direct match to Reference Image 2) */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3 px-1">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-white">Connected Robots:</h2>
          <span className="text-xs text-zinc-400 font-mono">{robots.length} Online</span>
        </div>

        <div className="space-y-2.5">
          {robots.map(robot => {
            const isSelected = robot.id === selectedRobot.id;

            return (
              <div
                key={robot.id}
                onClick={() => setSelectedRobotId(robot.id)}
                className={`relative flex items-center justify-between p-3.5 rounded-2xl cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-[var(--accent-color)] text-white glow-accent shadow-lg shadow-red-950/40'
                    : 'bg-[#11131c] hover:bg-[#161a25] border border-white/10 text-zinc-200'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full overflow-hidden bg-black border border-white/20 shrink-0">
                    <img 
                      src={robot.avatar} 
                      alt={robot.name} 
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-white" />
                      <h3 className="text-sm font-black tracking-wide uppercase">{robot.displayName}</h3>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] opacity-80 mt-0.5">
                      <span>{robot.strategy}</span>
                      <span>·</span>
                      <span className="font-mono">{robot.assignedSymbols.slice(0, 3).join(', ')}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      openRobotSettings(robot.id);
                    }}
                    className={`p-2 rounded-full ${
                      isSelected ? 'bg-black/30 hover:bg-black/50 text-white' : 'bg-white/5 hover:bg-white/10 text-zinc-300'
                    }`}
                    title="Robot Settings"
                  >
                    <Sliders className="w-4 h-4" />
                  </button>
                  <ChevronRight className="w-4 h-4 opacity-70" />
                </div>
              </div>
            );
          })}

          {/* "+ CONNECT YOUR EDGE EA (USE LICENSE KEY)" Button */}
          <button
            onClick={() => setIsAddAccountModalOpen(true)}
            className="w-full flex items-center gap-3 p-3.5 rounded-2xl bg-[var(--accent-color)] text-white glow-accent hover:brightness-110 active:scale-[0.99] transition-all shadow-lg shadow-red-950/40"
          >
            <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center shrink-0">
              <Plus className="w-5 h-5 text-white" />
            </div>
            <div className="text-left">
              <div className="text-xs font-black uppercase tracking-wider">CONNECT YOUR EDGE EA</div>
              <div className="text-[10px] tracking-wide text-white/80 uppercase font-mono">USE LICENSE KEY</div>
            </div>
          </button>
        </div>
      </div>

      {/* Live Terminal Console Drawer Preview (Reference Image 3) */}
      <div className="bg-[#0b0d13] border border-white/10 rounded-2xl p-4 shadow-xl">
        <div className="flex items-center justify-between pb-2.5 border-b border-white/10 mb-3">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-[var(--accent-color)]" />
            <span className="text-xs font-extrabold uppercase tracking-wider text-white">Live Execution Console</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[10px] font-mono text-zinc-400">Server Connected</span>
          </div>
        </div>

        <div className="space-y-1.5 font-mono text-xs text-zinc-300 max-h-32 overflow-y-auto pr-1">
          {logs.slice(0, 4).map(log => (
            <div key={log.id} className="flex items-start gap-2 leading-relaxed">
              <span className="text-[10px] text-zinc-500 whitespace-nowrap">{log.timestamp}</span>
              <span className="text-zinc-400">›</span>
              <span className="text-zinc-200">
                <strong className="text-white">{log.title}:</strong> {log.message}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-3 pt-2.5 border-t border-white/5 flex items-center justify-between text-[11px]">
          <span className="text-zinc-500">Active Positions: <strong className="text-white font-mono">{positions.length}</strong></span>
          <button 
            onClick={() => setActiveTab('metatrader')}
            className="text-[var(--accent-color)] font-semibold hover:underline flex items-center gap-1"
          >
            Open Live Monitor <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
