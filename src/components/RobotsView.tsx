import React from 'react';
import { useTrading } from '../context/TradingContext.tsx';
import { RobotId } from '../types/index.ts';
import { 
  Play, 
  Pause, 
  Sliders, 
  TrendingUp, 
  Layers, 
  ShieldAlert, 
  CheckCircle2, 
  Zap, 
  Activity, 
  ArrowUpRight,
  Target,
  BarChart2
} from 'lucide-react';

export const RobotsView: React.FC = () => {
  const { 
    robots, 
    toggleRobotStatus, 
    openRobotSettings, 
    selectedRobot, 
    setSelectedRobotId,
    setIsSymbolModalOpen
  } = useTrading();

  return (
    <div className="pb-28 pt-2 max-w-4xl mx-auto px-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-white flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent-color)] glow-accent" />
            AI Trading Fleet
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Independent automated execution strategies powered by desktop MT5 EA bridge.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-zinc-400 bg-zinc-900 border border-white/10 rounded-lg px-3 py-1">
            Active: <strong className="text-white">{robots.filter(r => r.status === 'running').length} / {robots.length}</strong>
          </span>
        </div>
      </div>

      {/* Grid of the 3 Robots */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {robots.map(robot => {
          const isRunning = robot.status === 'running';
          const isSelected = robot.id === selectedRobot.id;

          return (
            <div 
              key={robot.id}
              className={`cyber-panel rounded-3xl p-5 flex flex-col justify-between transition-all relative overflow-hidden ${
                isSelected ? 'border-[var(--accent-color)] glow-accent-subtle ring-1 ring-[var(--accent-color)]/50' : 'hover:border-white/20'
              }`}
            >
              {/* Top Accent Light */}
              <div 
                className="absolute top-0 left-0 right-0 h-1"
                style={{ backgroundColor: isRunning ? 'var(--accent-color)' : '#71717a' }}
              />

              <div>
                {/* Robot Header & Avatar */}
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className="flex items-center gap-3">
                    <div className="relative w-14 h-14 rounded-full p-0.5 bg-black border-2 border-[var(--accent-color)] glow-accent-subtle shrink-0 overflow-hidden">
                      <img 
                        src={robot.avatar} 
                        alt={robot.name} 
                        className="w-full h-full object-cover rounded-full"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--accent-color)]">
                        {robot.id.replace('_', ' ')}
                      </span>
                      <h2 className="text-base font-black text-white leading-tight uppercase">
                        {robot.name}
                      </h2>
                      <span className="text-[11px] text-zinc-400 block mt-0.5">{robot.strategy}</span>
                    </div>
                  </div>
                </div>

                {/* Strategy Tagline */}
                <div className="p-2.5 rounded-xl bg-black/40 border border-white/5 mb-4">
                  <p className="text-xs text-zinc-300 leading-snug">{robot.tagline}</p>
                </div>

                {/* Performance Metrics */}
                <div className="grid grid-cols-2 gap-2 mb-4 text-xs font-mono">
                  <div className="bg-zinc-900/60 p-2 rounded-xl border border-white/5">
                    <span className="text-[10px] text-zinc-500 uppercase block font-sans">Win Rate</span>
                    <span className="text-sm font-bold text-emerald-400">{robot.performance.winRate}%</span>
                    <span className="text-[10px] text-zinc-400 block mt-0.5 font-sans">{robot.performance.winningTrades}W / {robot.performance.losingTrades}L</span>
                  </div>
                  <div className="bg-zinc-900/60 p-2 rounded-xl border border-white/5">
                    <span className="text-[10px] text-zinc-500 uppercase block font-sans">Profit Factor</span>
                    <span className="text-sm font-bold text-white">{robot.performance.profitFactor}</span>
                    <span className="text-[10px] text-zinc-400 block mt-0.5 font-sans">DD: {robot.performance.maxDrawdownPercent}%</span>
                  </div>
                  <div className="bg-zinc-900/60 p-2 rounded-xl border border-white/5">
                    <span className="text-[10px] text-zinc-500 uppercase block font-sans">Net Profit</span>
                    <span className="text-sm font-bold text-emerald-400">+${robot.performance.netProfit.toLocaleString()}</span>
                  </div>
                  <div className="bg-zinc-900/60 p-2 rounded-xl border border-white/5">
                    <span className="text-[10px] text-zinc-500 uppercase block font-sans">Today</span>
                    <span className="text-sm font-bold text-zinc-200">+${robot.performance.todayProfit.toFixed(2)}</span>
                  </div>
                </div>

                {/* Assigned Symbols */}
                <div className="mb-4">
                  <div className="flex items-center justify-between text-[11px] mb-1.5">
                    <span className="text-zinc-400 uppercase font-semibold">Active Symbols</span>
                    <button 
                      onClick={() => {
                        setSelectedRobotId(robot.id);
                        setIsSymbolModalOpen(true);
                      }}
                      className="text-[var(--accent-color)] hover:underline font-medium"
                    >
                      Edit
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {robot.assignedSymbols.map(sym => (
                      <span key={sym} className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-200 border border-white/5">
                        {sym}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Last Signal Telemetry */}
                {robot.lastSignal && (
                  <div className="mb-4 p-2.5 rounded-xl bg-zinc-900/90 border border-white/5 text-[11px]">
                    <div className="flex items-center justify-between font-mono mb-1">
                      <span className="text-zinc-500">Last Setup:</span>
                      <span className={`font-bold ${robot.lastSignal.type === 'BUY' ? 'text-emerald-400' : 'text-red-400'}`}>
                        {robot.lastSignal.type} {robot.lastSignal.symbol} @ {robot.lastSignal.price}
                      </span>
                    </div>
                    <p className="text-[10px] text-zinc-400 truncate">{robot.lastSignal.reason}</p>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-white/10 flex items-center gap-2">
                <button
                  onClick={() => toggleRobotStatus(robot.id, isRunning ? 'paused' : 'running')}
                  className={`flex-1 py-2.5 px-3 rounded-xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all ${
                    isRunning 
                      ? 'bg-amber-500 text-black hover:bg-amber-400' 
                      : 'bg-[var(--accent-color)] text-white glow-accent hover:brightness-110'
                  }`}
                >
                  {isRunning ? (
                    <>
                      <Pause className="w-4 h-4 fill-black" />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-white" />
                      Start
                    </>
                  )}
                </button>

                <button
                  onClick={() => openRobotSettings(robot.id)}
                  className="p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-zinc-200 transition-colors"
                  title="Configure Strategy Parameters"
                >
                  <Sliders className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
