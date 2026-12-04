import React from 'react';
import { useTrading } from '../context/TradingContext.tsx';
import { Cloud, Shield, Sun, Moon } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallBanner.tsx';

export const TopBar: React.FC = () => {
  const {
    user,
    activeAccount,
    toggleTradingMode,
    publicConfig,
    activeTab,
    setActiveTab,
    themeMode,
    toggleThemeMode,
  } = useTrading();
  const isOnline = Boolean(activeAccount?.terminalOnline && activeAccount?.brokerVerified);
  const isMismatch = activeAccount?.verificationStatus === 'mismatch';
  const isDark = themeMode === 'dark';

  return (
    <header className="sticky top-0 z-40 w-full bg-white/90 dark:bg-[#060709]/90 backdrop-blur-md border-b border-[#E2E8F0] dark:border-white/5 px-4 py-2.5 transition-colors duration-200">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
        {/* Left: User & Connected Broker Identity */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-[var(--accent-color)] glow-accent-subtle bg-slate-900 dark:bg-black flex items-center justify-center">
              <span className="text-sm font-black uppercase text-white">
                {(user?.name || 'T').slice(0, 2)}
              </span>
            </div>
            <span
              className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-black ${
                isOnline ? 'bg-emerald-500' : isMismatch ? 'bg-red-500' : 'bg-slate-400 dark:bg-zinc-600'
              }`}
            />
          </div>

          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight text-[#0F172A] dark:text-white truncate">
                {user?.name || 'Trader'}
              </span>
              <span className="px-1.5 py-0.2 text-[10px] font-extrabold uppercase tracking-wider rounded bg-amber-500/15 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                {user?.tier || 'PRO'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400">
              <span className="truncate max-w-[120px] sm:max-w-[180px]">
                {activeAccount ? activeAccount.broker : publicConfig.providerLabel}
              </span>
              {activeAccount && (
                <>
                  <span aria-hidden="true" className="text-slate-400 dark:text-zinc-600">·</span>
                  <span className="font-mono text-[10px] text-slate-500 dark:text-zinc-500">#{activeAccount.login}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Center: Active Cloud API Status (Click to open Admin API Switcher) */}
        <div className="hidden md:flex items-center gap-3">
          <button
            onClick={() => setActiveTab('admin')}
            className="flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 dark:bg-zinc-900/80 border border-[#E2E8F0] dark:border-white/10 hover:border-[var(--accent-color)] transition-colors text-xs text-slate-700 dark:text-zinc-300 whitespace-nowrap shrink-0"
            title="Switch Cloud Broker API (TickerAll / MetaApi / Custom) in Admin Console"
          >
            <Cloud
              className={`w-3.5 h-3.5 ${
                isOnline
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : publicConfig.hasApiKey
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-400 dark:text-zinc-500'
              }`}
            />
            <span className="font-mono text-[11px]">
              {publicConfig.providerLabel}:{' '}
              <strong
                className={
                  isOnline
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : publicConfig.hasApiKey
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-600 dark:text-zinc-400'
                }
              >
                {isOnline ? 'VERIFIED' : publicConfig.hasApiKey ? 'READY' : 'SETUP API'}
              </strong>
            </span>
          </button>
        </div>

        {/* Right: Admin, APK Popup, Live / Demo Mode Switch, and Theme Mode Toggle */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            onClick={() => setActiveTab(activeTab === 'admin' ? 'home' : 'admin')}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-[11px] font-bold transition-all whitespace-nowrap shrink-0 ${
              activeTab === 'admin'
                ? 'bg-[var(--accent-color)] border-[var(--accent-color)] text-white glow-accent'
                : 'bg-slate-100 dark:bg-zinc-900/90 border-[#E2E8F0] dark:border-white/10 hover:border-[var(--accent-color)] text-slate-700 dark:text-zinc-300 hover:text-[#0F172A] dark:hover:text-white'
            }`}
            title="Admin API & APK Console"
          >
            <Shield className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Admin</span>
          </button>

          <PWAInstallButton variant="compact" />

          <div className="flex items-center bg-slate-100 dark:bg-zinc-900/90 rounded-full p-1 border border-[#E2E8F0] dark:border-white/10">
            <button
              onClick={() => toggleTradingMode('DEMO')}
              className={`px-2.5 sm:px-3 py-1 rounded-full text-xs font-semibold tracking-wide transition-all whitespace-nowrap shrink-0 ${
                user?.activeTradingMode === 'DEMO'
                  ? 'bg-amber-500 text-black font-bold shadow-md shadow-amber-500/20'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              DEMO
            </button>
            <button
              onClick={() => toggleTradingMode('LIVE')}
              className={`px-2.5 sm:px-3 py-1 rounded-full text-xs font-semibold tracking-wide transition-all whitespace-nowrap shrink-0 ${
                user?.activeTradingMode === 'LIVE'
                  ? 'bg-[var(--accent-color)] text-white font-bold glow-accent shadow-md shadow-red-600/30'
                  : 'text-slate-600 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              LIVE
            </button>
          </div>

          {/* Sun / Moon Theme Toggle Button */}
          <button
            type="button"
            onClick={toggleThemeMode}
            aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="w-9 h-9 rounded-full flex items-center justify-center bg-slate-100 dark:bg-zinc-900/90 border border-[#E2E8F0] dark:border-white/10 hover:border-[var(--accent-color)] text-slate-700 dark:text-amber-300 hover:text-[#0F172A] dark:hover:text-amber-200 transition-all active:scale-95 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-color)]"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4 text-slate-700" />}
          </button>
        </div>
      </div>
    </header>
  );
};
