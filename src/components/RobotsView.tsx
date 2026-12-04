import React from 'react';
import { useTrading } from '../context/TradingContext.tsx';
import { LotSizeControl } from './LotSizeControl.tsx';
import { Play, Square, Sliders, ShieldAlert, ShieldCheck, FlaskConical, Flame } from 'lucide-react';

export const RobotsView: React.FC = () => {
  const {
    robots,
    symbols,
    toggleRobotStatus,
    hasVerifiedAccount,
    startError,
    openRobotSettings,
    openRobotBacktest,
    updateRobotLotSize,
    updateRobotSensitivity,
    selectedRobot,
    setSelectedRobotId,
    setIsSymbolModalOpen,
    setIsAddAccountModalOpen,
  } = useTrading();

  const getSymbolHealth = (symName: string) => {
    const match = symbols.find(
      s => s.symbol.toUpperCase() === symName.toUpperCase() || s.brokerSymbol?.toUpperCase() === symName.toUpperCase()
    );
    const isSynced = Boolean(match && match.syncStatus === 'synced' && match.bid !== null);
    return { isSynced, match };
  };

  return (
    <div className="pb-28 pt-2 max-w-5xl mx-auto px-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-[#0F172A] dark:text-white flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent-color)] glow-accent" />
            AI Trading Fleet
          </h1>
          <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
            Each robot executes trades on your verified Demo or Live MT5 account using your configured lot size & strategy rules.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-xs font-mono border rounded-lg px-3 py-1 flex items-center gap-1.5 ${
            hasVerifiedAccount
              ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-500/30'
              : 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-zinc-900 border-amber-200 dark:border-amber-500/30'
          }`}>
            {hasVerifiedAccount ? <ShieldCheck className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
            {hasVerifiedAccount ? 'Broker Verified' : 'Account Unverified'}
          </span>
          <span className="text-xs font-mono text-slate-600 dark:text-zinc-400 bg-white dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-lg px-3 py-1">
            Running: <strong className="text-[#0F172A] dark:text-white">{robots.filter(r => r.status === 'running').length} / {robots.length}</strong>
          </span>
        </div>
      </div>

      {!hasVerifiedAccount && (
        <div className="mb-5 p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5 text-slate-700 dark:text-zinc-300">
            <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <span>
              {startError || 'Robots cannot enter RUNNING state until a Demo or Live MT5 account is connected and verified with real broker telemetry. You can adjust lot sizes and run Backtests anytime.'}
            </span>
          </div>
          <button
            onClick={() => setIsAddAccountModalOpen(true)}
            className="px-3.5 py-1.5 rounded-xl bg-[var(--accent-color)] text-white font-bold uppercase text-[11px] shrink-0"
          >
            Connect Account
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {robots.map(robot => {
          const isRunning = robot.status === 'running' && hasVerifiedAccount;
          const isSelected = robot.id === selectedRobot.id;

          return (
            <div
              key={robot.id}
              onClick={() => setSelectedRobotId(robot.id)}
              className={`cyber-panel rounded-3xl p-5 flex flex-col justify-between transition-all relative overflow-hidden cursor-pointer ${
                isSelected
                  ? 'border-[var(--accent-color)] glow-accent-subtle ring-1 ring-[var(--accent-color)]/50'
                  : 'hover:border-slate-300 dark:hover:border-white/20'
              }`}
            >
              <div
                className="absolute top-0 left-0 right-0 h-1"
                style={{ backgroundColor: isRunning ? '#10B981' : '#94a3b8' }}
              />

              <div>
                {/* Robot Header with RUNNING/STOPPED badge */}
                <div className="flex items-start justify-between gap-3 mb-3.5">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-14 h-14 rounded-full bg-slate-50 dark:bg-black border-2 shrink-0 flex items-center justify-center font-mono text-[10px] font-black tracking-wider ${
                        isRunning
                          ? 'border-emerald-500 dark:border-emerald-400 text-emerald-600 dark:text-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.3)]'
                          : 'border-[var(--accent-color)] text-[var(--accent-color)]'
                      }`}
                    >
                      {isRunning ? 'RUNNING' : 'STOPPED'}
                    </div>
                    <div>
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--accent-color)]">
                        {robot.id.replace('_', ' ')}
                      </span>
                      <h2 className="text-base font-black text-[#0F172A] dark:text-white leading-tight uppercase">
                        {robot.displayName}
                      </h2>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400 block mt-0.5">{robot.strategy}</span>
                    </div>
                  </div>
                </div>

                {/* Strategy Tagline */}
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-black/40 border border-[#E2E8F0] dark:border-white/5 mb-3.5">
                  <p className="text-xs text-slate-700 dark:text-zinc-300 leading-snug">{robot.tagline}</p>
                </div>

                {/* Interactive Adjustable Lot Size Control directly on Robot Card */}
                <div className="p-3 rounded-2xl bg-slate-50/90 dark:bg-zinc-900/70 border border-[#E2E8F0] dark:border-white/10 mb-3">
                  <LotSizeControl
                    compact
                    value={robot.settings.fixedLot}
                    lotType={robot.settings.lotType}
                    riskPercent={robot.settings.riskPercent}
                    label="Trade Lot Size"
                    onChange={(nextLot) => {
                      void updateRobotLotSize(robot.id, nextLot, true);
                    }}
                  />
                </div>

                {/* Signal Sensitivity / Scalping Mode Toggle */}
                <div
                  onClick={e => e.stopPropagation()}
                  className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-zinc-900/70 border border-[#E2E8F0] dark:border-white/10 mb-3.5 flex items-center justify-between gap-2"
                >
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-zinc-400 flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5 text-amber-500" />
                    Sensitivity
                  </span>
                  <div className="inline-flex rounded-lg p-0.5 bg-slate-200/70 dark:bg-black/50 border border-[#E2E8F0] dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => void updateRobotSensitivity(robot.id, 'normal')}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase transition-colors ${
                        (robot.settings.signalSensitivity || 'normal') === 'normal'
                          ? 'bg-white dark:bg-zinc-800 text-[#0F172A] dark:text-white shadow-sm'
                          : 'text-slate-500 dark:text-zinc-400'
                      }`}
                    >
                      Normal
                    </button>
                    <button
                      type="button"
                      onClick={() => void updateRobotSensitivity(robot.id, 'aggressive')}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase transition-colors ${
                        robot.settings.signalSensitivity === 'aggressive'
                          ? 'bg-amber-500 text-black shadow-sm'
                          : 'text-slate-500 dark:text-zinc-400'
                      }`}
                    >
                      Aggressive
                    </button>
                  </div>
                </div>

                {/* Configured Strategy Parameters & Performance */}
                <div className="grid grid-cols-2 gap-2 mb-3.5 text-xs font-mono">
                  <div className="bg-slate-50 dark:bg-zinc-900/60 p-2 rounded-xl border border-[#E2E8F0] dark:border-white/5">
                    <span className="text-[10px] text-slate-500 dark:text-zinc-500 uppercase block font-sans">SL / TP1</span>
                    <span className="text-sm font-bold text-[#0F172A] dark:text-white">
                      {robot.settings.stopLossPoints} / {robot.settings.takeProfit1Points}
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-zinc-400 block mt-0.5 font-sans">
                      Max {robot.settings.maxOpenTrades} open
                    </span>
                  </div>
                  <div className="bg-slate-50 dark:bg-zinc-900/60 p-2 rounded-xl border border-[#E2E8F0] dark:border-white/5">
                    <span className="text-[10px] text-slate-500 dark:text-zinc-500 uppercase block font-sans">Win Rate / Net</span>
                    <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">{robot.performance.winRate}%</span>
                    <span className={`text-[10px] block mt-0.5 font-mono ${robot.performance.netProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                      {robot.performance.netProfit >= 0 ? '+' : ''}${robot.performance.netProfit.toFixed(2)} ({robot.performance.totalTrades})
                    </span>
                  </div>
                </div>

                {/* Assigned Symbols with Sync Health Indicators */}
                <div className="mb-4">
                  <div className="flex items-center justify-between text-[11px] mb-1.5">
                    <span className="text-slate-500 dark:text-zinc-400 uppercase font-semibold">Active Symbols</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedRobotId(robot.id);
                        setIsSymbolModalOpen(true);
                      }}
                      className="text-[var(--accent-color)] hover:underline font-medium"
                    >
                      Manage & Sync
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {robot.assignedSymbols.length === 0 ? (
                      <span className="text-[11px] text-slate-500 dark:text-zinc-500">No symbols assigned</span>
                    ) : (
                      robot.assignedSymbols.map(sym => {
                        const { isSynced, match } = getSymbolHealth(sym);
                        return (
                          <span
                            key={sym}
                            title={
                              isSynced
                                ? `${sym}: Synced / Good · Bid ${match?.bid} · Spread ${match?.spread ?? 0} pts`
                                : `${sym}: ${match?.syncReason || 'Not synced — click Manage & Sync'}`
                            }
                            className={`text-[10px] font-mono px-2 py-0.5 rounded-md border flex items-center gap-1.5 ${
                              isSynced
                                ? 'bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                                : 'bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border-[#E2E8F0] dark:border-white/10'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                isSynced ? 'bg-emerald-500' : 'bg-amber-500'
                              }`}
                            />
                            {sym}
                          </span>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons: Start/Stop + Backtest + Settings */}
              <div className="pt-3 border-t border-[#E2E8F0] dark:border-white/10 space-y-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleRobotStatus(robot.id, isRunning ? 'stopped' : 'running');
                    }}
                    className={`flex-1 py-2.5 px-3 rounded-xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all ${
                      isRunning
                        ? 'bg-emerald-500 text-black hover:bg-emerald-400'
                        : 'bg-[var(--accent-color)] text-white glow-accent hover:brightness-110'
                    }`}
                  >
                    {isRunning ? (
                      <>
                        <Square className="w-4 h-4 fill-black" />
                        Stop
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-white" />
                        Start
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openRobotSettings(robot.id);
                    }}
                    className="p-2.5 rounded-xl bg-slate-100 dark:bg-zinc-900 hover:bg-slate-200 dark:hover:bg-zinc-800 border border-[#E2E8F0] dark:border-white/10 text-slate-700 dark:text-zinc-200 transition-colors"
                    title="Configure Strategy Parameters"
                  >
                    <Sliders className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openRobotBacktest(robot.id);
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-slate-100 dark:bg-zinc-900 hover:bg-slate-200 dark:hover:bg-zinc-800 border border-[#E2E8F0] dark:border-white/10 text-[#0F172A] dark:text-zinc-100 font-bold text-[11px] uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
                >
                  <FlaskConical className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                  Backtest {robot.id === 'crt_ai' ? 'CRT' : robot.id === 'straddle_ai' ? 'Straddle' : 'EMA'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
