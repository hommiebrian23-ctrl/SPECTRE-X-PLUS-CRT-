import React from 'react';
import { useTrading } from '../context/TradingContext.tsx';
import { LotSizeControl } from './LotSizeControl.tsx';
import { ExecutionDebugConsole } from './ExecutionDebugConsole.tsx';
import {
  Trash2,
  Play,
  Square,
  TrendingUp,
  Plus,
  Terminal,
  ChevronRight,
  Sliders,
  Radio,
  ShieldAlert,
  ShieldCheck,
  FlaskConical,
  Flame,
} from 'lucide-react';

export const HomeDashboard: React.FC = () => {
  const {
    accounts,
    activeAccount,
    selectedRobot,
    setSelectedRobotId,
    robots,
    toggleRobotStatus,
    hasVerifiedAccount,
    startError,
    setIsSymbolModalOpen,
    setIsDeleteRobotModalOpen,
    setIsAddAccountModalOpen,
    openRobotSettings,
    openRobotBacktest,
    updateRobotLotSize,
    updateRobotSensitivity,
    riskSettings,
    positions,
    pendingOrders,
    logs,
    setActiveTab,
    publicConfig,
    syncProviderAccounts,
  } = useTrading();

  const verifiedAccount =
    (activeAccount?.terminalOnline && activeAccount?.brokerVerified ? activeAccount : null) ||
    accounts.find(a => a.status === 'connected' && a.terminalOnline && a.brokerVerified) ||
    null;

  const isRobotRunning = selectedRobot.status === 'running' && Boolean(verifiedAccount);
  const statusLabel = isRobotRunning ? 'RUNNING' : 'STOPPED';

  const targetPercent = Math.min(100, Math.max(0, (riskSettings.todayProfit / (riskSettings.maxDailyProfitTarget || 1000)) * 100));

  return (
    <div className="relative pb-24 pt-2 max-w-xl mx-auto px-4">
      {/* Background radial glow */}
      <div
        className="absolute top-12 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full blur-[100px] pointer-events-none -z-10 opacity-15 dark:opacity-40 transition-colors duration-500"
        style={{ backgroundColor: 'var(--accent-color)' }}
      />

      {/* Hero Centerpiece: Circular RUNNING / STOPPED Core & Robot Identification */}
      <div className="flex flex-col items-center text-center mt-2 mb-6">
        <div className="relative group cursor-pointer" onClick={() => openRobotSettings(selectedRobot.id)}>
          {/* Outer Pulsating Ring */}
          <div
            className={`absolute -inset-1.5 rounded-full blur-md transition-all duration-700 ${
              isRobotRunning ? 'opacity-45 dark:opacity-75 animate-pulse' : 'opacity-15 dark:opacity-25'
            }`}
            style={{ backgroundColor: isRobotRunning ? '#10B981' : 'var(--accent-color)' }}
          />

          {/* Circular Status Core replacing picture */}
          <div
            className={`relative w-44 h-44 sm:w-48 sm:h-48 rounded-full p-3 bg-white dark:bg-[#080a0f] border-2 shadow-xl dark:shadow-2xl overflow-hidden flex flex-col items-center justify-center transition-all duration-300 ${
              isRobotRunning
                ? 'border-emerald-500 dark:border-emerald-400 shadow-[0_8px_28px_rgba(16,185,129,0.28)] dark:shadow-[0_0_30px_rgba(16,185,129,0.4)]'
                : 'border-[var(--accent-color)] glow-accent'
            }`}
          >
            {/* Subtle cyber radar ring inside circle */}
            <div
              className={`absolute inset-3 rounded-full border border-dashed pointer-events-none ${
                isRobotRunning ? 'border-emerald-500/40 animate-[spin_18s_linear_infinite]' : 'border-slate-300 dark:border-white/10'
              }`}
            />

            <span
              className={`text-[10px] font-mono uppercase tracking-[0.18em] mb-1 flex items-center gap-1 font-semibold ${
                isRobotRunning
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : hasVerifiedAccount
                    ? 'text-emerald-600 dark:text-emerald-400/90'
                    : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {isRobotRunning
                ? `VERIFIED ${verifiedAccount?.accountType} ACTIVE`
                : hasVerifiedAccount
                  ? `${verifiedAccount?.accountType} VERIFIED · READY`
                  : 'BROKER NOT VERIFIED'}
            </span>

            <span
              className={`text-2xl sm:text-3xl font-black tracking-widest uppercase select-none ${
                isRobotRunning
                  ? 'text-emerald-600 dark:text-emerald-400 dark:drop-shadow-[0_0_14px_rgba(16,185,129,0.7)]'
                  : 'text-[var(--accent-color)] glow-text'
              }`}
            >
              {statusLabel}
            </span>

            <span className="text-[10px] font-mono text-slate-500 dark:text-zinc-400 mt-1.5">
              {selectedRobot.assignedSymbols.length} Symbols · {selectedRobot.settings.lotType === 'fixed' ? `${Number(selectedRobot.settings.fixedLot).toFixed(2)} Lot` : `${selectedRobot.settings.riskPercent}% Risk`}
            </span>
          </div>
        </div>

        {/* Robot Identity Prose */}
        <div className="mt-4">
          <p className="text-xs uppercase tracking-widest text-slate-500 dark:text-zinc-400 font-medium">You&apos;re Trading With</p>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0F172A] dark:text-white uppercase mt-0.5 glow-text">
            {selectedRobot.displayName}
          </h1>
          <p className="text-[11px] text-slate-600 dark:text-zinc-400 max-w-xs mx-auto mt-1">{selectedRobot.tagline}</p>
        </div>
      </div>

      {/* The 3 Iconic Action Buttons Container */}
      <div className="bg-white/95 dark:bg-[#10131a]/90 backdrop-blur-xl border border-[#E2E8F0] dark:border-white/10 rounded-full p-2.5 shadow-lg shadow-slate-900/5 dark:shadow-xl max-w-sm mx-auto mb-4 flex items-center justify-between">
        {/* Button 1: DELETE */}
        <button
          onClick={() => setIsDeleteRobotModalOpen(true)}
          className="group flex flex-col items-center justify-center gap-1 w-20 py-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/5 active:scale-95 transition-all"
        >
          <div className="w-11 h-11 rounded-full bg-[var(--accent-color)] flex items-center justify-center text-white shadow-md shadow-red-900/20 group-hover:scale-105 transition-transform">
            <Trash2 className="w-5 h-5" />
          </div>
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-white">DELETE</span>
        </button>

        {/* Button 2: START / STOP */}
        <button
          onClick={() => toggleRobotStatus(selectedRobot.id, isRobotRunning ? 'stopped' : 'running')}
          className="group flex flex-col items-center justify-center gap-1 w-24 py-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-white/5 active:scale-95 transition-all"
        >
          <div
            className={`w-14 h-14 rounded-full flex items-center justify-center text-white shadow-xl dark:shadow-2xl group-hover:scale-105 transition-transform ${
              isRobotRunning ? 'bg-emerald-500 shadow-[0_0_24px_rgba(16,185,129,0.45)]' : 'bg-[var(--accent-color)] glow-accent'
            }`}
          >
            {isRobotRunning ? (
              <Square className="w-6 h-6 fill-white" />
            ) : (
              <Play className="w-7 h-7 fill-white translate-x-0.5" />
            )}
          </div>
          <span className="text-[11px] font-black uppercase tracking-wider text-[#0F172A] dark:text-white">
            {isRobotRunning ? 'STOP' : 'START'}
          </span>
        </button>

        {/* Button 3: SYMBOLS */}
        <button
          onClick={() => setIsSymbolModalOpen(true)}
          className="group flex flex-col items-center justify-center gap-1 w-20 py-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/5 active:scale-95 transition-all"
        >
          <div className="w-11 h-11 rounded-full bg-[var(--accent-color)] flex items-center justify-center text-white shadow-md shadow-red-900/20 group-hover:scale-105 transition-transform">
            <TrendingUp className="w-5 h-5" />
          </div>
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-white">SYMBOLS</span>
        </button>
      </div>

      {/* Quick Lot Size, Sensitivity Mode & Backtest Strip for Active Robot */}
      <div className="bg-white dark:bg-[#0e1017]/90 border border-[#E2E8F0] dark:border-white/10 rounded-2xl p-3.5 mb-5 shadow-sm dark:shadow-none space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1">
            <LotSizeControl
              compact
              value={selectedRobot.settings.fixedLot}
              lotType={selectedRobot.settings.lotType}
              riskPercent={selectedRobot.settings.riskPercent}
              label={`${selectedRobot.displayName} · Lot Size`}
              onChange={(nextLot) => {
                void updateRobotLotSize(selectedRobot.id, nextLot, true);
              }}
            />
          </div>
          <button
            type="button"
            onClick={() => openRobotBacktest(selectedRobot.id)}
            className="sm:w-36 py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-zinc-900 hover:bg-slate-200 dark:hover:bg-zinc-800 border border-[#E2E8F0] dark:border-white/10 text-[#0F172A] dark:text-white font-bold text-[11px] uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors shrink-0"
          >
            <FlaskConical className="w-4 h-4 text-[var(--accent-color)]" />
            Backtest
          </button>
        </div>

        {/* Signal Sensitivity / Scalping Mode Quick Toggle */}
        <div className="pt-2.5 border-t border-[#E2E8F0] dark:border-white/5 flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-amber-500" />
            Signal Sensitivity / Scalping Mode
          </span>
          <div className="inline-flex rounded-lg p-0.5 bg-slate-100 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10">
            <button
              type="button"
              onClick={() => void updateRobotSensitivity(selectedRobot.id, 'normal')}
              className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase transition-colors ${
                (selectedRobot.settings.signalSensitivity || 'normal') === 'normal'
                  ? 'bg-white dark:bg-zinc-800 text-[#0F172A] dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              Normal
            </button>
            <button
              type="button"
              onClick={() => void updateRobotSensitivity(selectedRobot.id, 'aggressive')}
              className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase transition-colors ${
                selectedRobot.settings.signalSensitivity === 'aggressive'
                  ? 'bg-amber-500 text-black shadow-sm'
                  : 'text-slate-500 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              Aggressive (Scalp)
            </button>
          </div>
        </div>
      </div>

      {/* Verification Guard Notice when No Verified Demo/Live Broker Account is Connected */}
      {(!hasVerifiedAccount || startError) && (
        <div className={`mb-5 rounded-2xl p-3.5 border text-xs ${
          startError
            ? 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-500/40 text-red-900 dark:text-red-200'
            : 'bg-amber-50/80 dark:bg-[#11131c]/90 border-amber-200 dark:border-amber-500/30 text-slate-700 dark:text-zinc-300'
        }`}>
          <div className="flex items-start gap-2.5">
            <ShieldAlert className={`w-4 h-4 shrink-0 mt-0.5 ${startError ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'}`} />
            <div className="flex-1 space-y-2">
              <div>
                <p className="font-bold text-[#0F172A] dark:text-white uppercase text-[11px] tracking-wide">
                  {startError ? 'Start Blocked · Broker Verification Required' : 'Connect & Verify Demo or Live Broker Account'}
                </p>
                <p className="text-[11px] opacity-90 mt-0.5">
                  {startError || `Robots stay STOPPED until a real Demo or Live broker account is fetched and verified via ${publicConfig.providerLabel}.`}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => syncProviderAccounts()}
                  className="px-3 py-1 rounded-lg bg-[var(--accent-color)] text-white font-bold text-[10px] uppercase"
                >
                  Sync {publicConfig.providerLabel}
                </button>
                <button
                  onClick={() => setIsAddAccountModalOpen(true)}
                  className="px-3 py-1 rounded-lg bg-white dark:bg-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-700 border border-[#E2E8F0] dark:border-transparent text-slate-800 dark:text-zinc-200 font-semibold text-[10px] uppercase"
                >
                  Connect Account
                </button>
                <button
                  onClick={() => setActiveTab('admin')}
                  className="px-3 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 hover:border-[var(--accent-color)] text-slate-800 dark:text-zinc-200 font-semibold text-[10px] uppercase"
                >
                  Admin API Config
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {verifiedAccount && (
        <div className="mb-5 rounded-2xl px-3.5 py-2.5 bg-emerald-50 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-500/30 flex flex-col gap-1.5 text-[11px] text-emerald-900 dark:text-emerald-200">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-semibold truncate">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="truncate">
                {(verifiedAccount.platform || 'mt5').toUpperCase()} {verifiedAccount.accountType} · #{verifiedAccount.login} ({verifiedAccount.server})
              </span>
            </span>
            <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400 font-bold shrink-0">
              {isRobotRunning ? 'RUNNING' : (verifiedAccount.rawStatus || 'ONLINE').toUpperCase()}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-emerald-800/85 dark:text-emerald-300/85 border-t border-emerald-200/70 dark:border-emerald-500/20 pt-1.5">
            <span>
              Margin: {verifiedAccount.currency} {verifiedAccount.margin.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span>
              Free Margin: {verifiedAccount.currency} {verifiedAccount.freeMargin.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>
      )}

      {/* Real Broker Account Telemetry Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-6">
        <div className="bg-white dark:bg-[#0e1017]/90 border border-[#E2E8F0] dark:border-white/5 shadow-sm dark:shadow-none rounded-2xl p-3 flex flex-col justify-between">
          <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 dark:text-zinc-400">Balance</span>
          <div className="mt-1">
            <span className="text-lg font-mono font-bold text-[#0F172A] dark:text-white tracking-tight tabular-nums">
              {(verifiedAccount || (activeAccount?.terminalOnline ? activeAccount : null))
                ? `${(verifiedAccount || activeAccount)!.currency} ${(verifiedAccount || activeAccount)!.balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                : '—'}
            </span>
          </div>
          <span className="text-[10px] text-slate-500 dark:text-zinc-500 truncate">
            {(verifiedAccount || activeAccount)
              ? `${(verifiedAccount || activeAccount)!.server} (${(verifiedAccount || activeAccount)!.accountType})`
              : 'No broker connected'}
          </span>
        </div>

        <div className="bg-white dark:bg-[#0e1017]/90 border border-[#E2E8F0] dark:border-white/5 shadow-sm dark:shadow-none rounded-2xl p-3 flex flex-col justify-between">
          <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 dark:text-zinc-400">Current Equity</span>
          <div className="mt-1">
            <span className="text-lg font-mono font-bold text-[#0F172A] dark:text-white tracking-tight tabular-nums">
              {(verifiedAccount || (activeAccount?.terminalOnline ? activeAccount : null))
                ? `${(verifiedAccount || activeAccount)!.currency} ${(verifiedAccount || activeAccount)!.equity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                : '—'}
            </span>
          </div>
          <span className={`text-[10px] font-mono ${(verifiedAccount || activeAccount) && (verifiedAccount || activeAccount)!.profit < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {(verifiedAccount || (activeAccount?.terminalOnline ? activeAccount : null))
              ? `${(verifiedAccount || activeAccount)!.profit >= 0 ? '+' : ''}${(verifiedAccount || activeAccount)!.profit.toFixed(2)} Floating`
              : `Awaiting ${publicConfig.providerLabel}`}
          </span>
        </div>

        <div className="bg-white dark:bg-[#0e1017]/90 border border-[#E2E8F0] dark:border-white/5 shadow-sm dark:shadow-none rounded-2xl p-3 flex flex-col justify-between">
          <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 dark:text-zinc-400">Today&apos;s Profit</span>
          <div className="mt-1">
            <span className="text-lg font-mono font-bold text-emerald-600 dark:text-emerald-400 tracking-tight tabular-nums">
              +${riskSettings.todayProfit.toFixed(2)}
            </span>
          </div>
          <div className="w-full bg-slate-200 dark:bg-zinc-800 rounded-full h-1.5 mt-1 overflow-hidden">
            <div 
              className="bg-emerald-500 dark:bg-emerald-400 h-full rounded-full transition-all duration-500" 
              style={{ width: `${targetPercent}%` }} 
            />
          </div>
        </div>

        <div className="bg-white dark:bg-[#0e1017]/90 border border-[#E2E8F0] dark:border-white/5 shadow-sm dark:shadow-none rounded-2xl p-3 flex flex-col justify-between">
          <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 dark:text-zinc-400">Daily DD Limit</span>
          <div className="mt-1">
            <span className="text-lg font-mono font-bold text-[#0F172A] dark:text-zinc-200 tracking-tight tabular-nums">
              ${riskSettings.todayLoss.toFixed(2)}
            </span>
          </div>
          <span className="text-[10px] text-slate-500 dark:text-zinc-400">
            Max ${riskSettings.maxDailyLossAmount} ({riskSettings.maxDailyDrawdownPercent}%)
          </span>
        </div>
      </div>

      {/* Connected Robots Section */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3 px-1">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-white">Connected Robots:</h2>
          <span className="text-xs text-slate-500 dark:text-zinc-400 font-mono">
            {robots.filter(r => r.status === 'running').length} / {robots.length} Running
          </span>
        </div>

        <div className="space-y-2.5">
          {robots.map(robot => {
            const isSelected = robot.id === selectedRobot.id;
            const robotActive = robot.status === 'running';

            return (
              <div
                key={robot.id}
                onClick={() => setSelectedRobotId(robot.id)}
                className={`relative flex items-center justify-between p-3.5 rounded-2xl cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-[var(--accent-color)] text-white glow-accent shadow-lg shadow-red-950/20 dark:shadow-red-950/40'
                    : 'bg-white dark:bg-[#11131c] hover:bg-slate-50 dark:hover:bg-[#161a25] border border-[#E2E8F0] dark:border-white/10 text-[#0F172A] dark:text-zinc-200 shadow-sm dark:shadow-none'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center font-mono text-[9px] font-black border shrink-0 ${
                    robotActive
                      ? isSelected
                        ? 'bg-emerald-500/25 border-emerald-300 text-emerald-100'
                        : 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-500 dark:border-emerald-400 text-emerald-700 dark:text-emerald-300'
                      : isSelected
                        ? 'bg-black/30 border-white/30 text-white/90'
                        : 'bg-slate-100 dark:bg-black/60 border-slate-300 dark:border-white/20 text-slate-600 dark:text-zinc-400'
                  }`}>
                    {robotActive ? 'RUN' : 'STOP'}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          robotActive
                            ? 'bg-emerald-400'
                            : isSelected
                              ? 'bg-white/70'
                              : 'bg-slate-400 dark:bg-white/60'
                        }`}
                      />
                      <h3 className="text-sm font-black tracking-wide uppercase">{robot.displayName}</h3>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] opacity-80 mt-0.5">
                      <span>{robot.strategy}</span>
                      <span>·</span>
                      <span className="font-mono">{robot.assignedSymbols.slice(0, 3).join(', ') || 'No symbols'}</span>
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
                      isSelected
                        ? 'bg-black/25 hover:bg-black/40 text-white'
                        : 'bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-zinc-300'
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

          {/* Connect Real MT5 Account Button */}
          <button
            onClick={() => setIsAddAccountModalOpen(true)}
            className="w-full flex items-center gap-3 p-3.5 rounded-2xl bg-[var(--accent-color)] text-white glow-accent hover:brightness-110 active:scale-[0.99] transition-all shadow-lg shadow-red-950/20 dark:shadow-red-950/40"
          >
            <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center shrink-0">
              <Plus className="w-5 h-5 text-white" />
            </div>
            <div className="text-left">
              <div className="text-xs font-black uppercase tracking-wider">CONNECT YOUR MT5 ACCOUNT</div>
              <div className="text-[10px] tracking-wide text-white/85 uppercase font-mono">DEMO OR LIVE BROKER LOGIN</div>
            </div>
          </button>
        </div>
      </div>

      {/* Live Terminal Console */}
      <div className="bg-white dark:bg-[#0b0d13] border border-[#E2E8F0] dark:border-white/10 rounded-2xl p-4 shadow-md shadow-slate-900/5 dark:shadow-xl">
        <div className="flex items-center justify-between pb-2.5 border-b border-[#E2E8F0] dark:border-white/10 mb-3">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-[var(--accent-color)]" />
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-white">Live Execution Console</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${activeAccount?.terminalOnline ? 'bg-emerald-500 dark:bg-emerald-400 animate-pulse' : 'bg-slate-400 dark:bg-zinc-500'}`} />
            <span className="text-[10px] font-mono text-slate-500 dark:text-zinc-400">
              {activeAccount?.terminalOnline ? `MT5 #${activeAccount.login} Connected` : 'No MT5 Terminal Connected'}
            </span>
          </div>
        </div>

        <div className="space-y-2 font-mono text-xs text-slate-700 dark:text-zinc-300 max-h-48 overflow-y-auto pr-1">
          {logs.length === 0 ? (
            <div className="py-3 text-center text-slate-500 dark:text-zinc-500 text-[11px] flex items-center justify-center gap-2">
              <Radio className="w-3.5 h-3.5 opacity-60" />
              <span>Connect your MT5 broker account and start a robot to stream live execution logs.</span>
            </div>
          ) : (
            logs.slice(0, 8).map(log => {
              const badgeClass =
                log.level === 'execution'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                  : log.level === 'signal'
                    ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-400 border-cyan-500/30'
                    : log.level === 'error'
                      ? 'bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30'
                      : log.level === 'alert'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30'
                        : 'bg-slate-200 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border-slate-300 dark:border-white/10';
              return (
                <div key={log.id} className="flex items-start gap-2 leading-relaxed">
                  <span className="text-[10px] text-slate-400 dark:text-zinc-500 whitespace-nowrap mt-0.5">{log.timestamp}</span>
                  <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border shrink-0 ${badgeClass}`}>
                    {log.level === 'execution' ? 'EXEC' : log.level}
                  </span>
                  <span className="text-slate-700 dark:text-zinc-200 break-words">
                    <strong className="text-[#0F172A] dark:text-white">{log.title}:</strong> {log.message}
                  </span>
                </div>
              );
            })
          )}
        </div>

        <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] dark:border-white/5 flex items-center justify-between text-[11px] flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <span className="text-slate-500 dark:text-zinc-500">
              Active Positions: <strong className="text-[#0F172A] dark:text-white font-mono">{positions.length}</strong>
            </span>
            <span className="text-slate-500 dark:text-zinc-500">
              Pending Orders: <strong className="text-cyan-700 dark:text-cyan-400 font-mono">{pendingOrders.length}</strong>
            </span>
          </div>
          <button 
            onClick={() => setActiveTab('metatrader')}
            className="text-[var(--accent-color)] font-semibold hover:underline flex items-center gap-1"
          >
            Open Live Monitor <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Real-Time Execution Debug Console & Demo Test Order Bar */}
      <div className="mt-4">
        <ExecutionDebugConsole />
      </div>
    </div>
  );
};
