import React, { useState } from 'react';
import { useTrading, THEME_CONFIGS } from '../context/TradingContext.tsx';
import { AccentTheme } from '../types/index.ts';
import { 
  Scan, 
  ChevronRight, 
  Droplet, 
  Check, 
  Shield, 
  LogOut, 
  RefreshCw,
  Sun,
  Moon,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallBanner.tsx';

export const SettingsView: React.FC = () => {
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const {
    user,
    themeMode,
    setThemeMode,
    themeSettings,
    setAccentTheme,
    setThemeBrightness,
    setIsChartScannerModalOpen,
    riskSettings,
    updateRiskSettings,
    resetDailyRisk,
    publicConfig,
    setActiveTab,
    showToast
  } = useTrading();

  const themeList: { key: AccentTheme; name: string; hex: string; avatar: string }[] = [
    { key: 'red', name: 'RED', hex: '#F20D16', avatar: '/assets/aistudio/image_20261024-170351__9325d73b.png' },
    { key: 'orange', name: 'ORANGE', hex: '#FF6B00', avatar: '/assets/aistudio/image_20261024-170411__3ebd24c6.png' },
    { key: 'cyan', name: 'CYAN', hex: '#00F0FF', avatar: '/assets/aistudio/image_20261024-170411__3ebd24c6.png' },
    { key: 'purple', name: 'PURPLE', hex: '#A855F7', avatar: '/assets/aistudio/image_20261024-170501__6ca1dea0.png' },
    { key: 'green', name: 'GREEN', hex: '#10B981', avatar: '/assets/aistudio/image_20261024-170351__9325d73b.png' },
    { key: 'gold', name: 'GOLD', hex: '#F59E0B', avatar: '/assets/aistudio/image_20261024-170411__3ebd24c6.png' },
  ];

  return (
    <div className="pb-28 pt-2 max-w-xl mx-auto px-4">
      {/* 1. CHART SCANNER BANNER */}
      <div 
        onClick={() => setIsChartScannerModalOpen(true)}
        className="cyber-panel-accent rounded-3xl p-4 mb-4 cursor-pointer hover:border-[var(--accent-color)] transition-all flex items-center justify-between group"
      >
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 dark:bg-black border border-[var(--accent-color)] glow-accent-subtle flex items-center justify-center text-[var(--accent-color)] group-hover:scale-105 transition-transform">
            <Scan className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base font-black uppercase tracking-tight text-[#0F172A] dark:text-white flex items-center gap-2">
              Chart Scanner
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-[var(--accent-color)] text-white">AI</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
              AI scans your chart and sends the signal
            </p>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-slate-400 dark:text-zinc-400 group-hover:text-[#0F172A] dark:group-hover:text-white group-hover:translate-x-1 transition-all" />
      </div>

      {/* ADMIN CLOUD API & APK CONSOLE ENTRY */}
      <div
        onClick={() => setActiveTab('admin')}
        className="cyber-panel rounded-3xl p-4 mb-6 cursor-pointer hover:border-[var(--accent-color)] transition-all flex items-center justify-between group"
      >
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-black border border-[#E2E8F0] dark:border-white/15 group-hover:border-[var(--accent-color)] flex items-center justify-center text-[var(--accent-color)] transition-colors">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-sm font-black uppercase tracking-tight text-[#0F172A] dark:text-white flex items-center gap-2">
              Admin API &amp; APK Console
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 dark:bg-zinc-800 text-emerald-700 dark:text-emerald-400">
                {publicConfig.provider.toUpperCase()}
              </span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
              Switch TickerAll / MetaApi / Custom API &amp; set GitHub APK link
            </p>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-slate-400 dark:text-zinc-400 group-hover:text-[#0F172A] dark:group-hover:text-white group-hover:translate-x-1 transition-all" />
      </div>

      {/* APPEARANCE & THEME (DARK MODE / LIGHT MODE) */}
      <div className="mb-6">
        <h3 className="text-xs uppercase font-extrabold tracking-widest text-slate-500 dark:text-zinc-400 mb-2 px-1">
          Appearance &amp; Theme
        </h3>

        <div className="cyber-panel rounded-3xl p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
              Choose your terminal display mode
            </p>
            <span className="text-[11px] font-mono font-semibold text-slate-500 dark:text-zinc-400">
              Active: {themeMode === 'dark' ? 'Dark Mode' : 'Light Mode'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Dark Mode Selector Card */}
            <button
              type="button"
              onClick={() => setThemeMode('dark')}
              aria-pressed={themeMode === 'dark'}
              className={`relative text-left rounded-2xl p-3.5 border-2 transition-all flex flex-col gap-3 cursor-pointer ${
                themeMode === 'dark'
                  ? 'border-[var(--accent-color)] bg-[#060709] text-white glow-accent-subtle'
                  : 'border-[#E2E8F0] dark:border-white/10 bg-slate-50 dark:bg-zinc-900/70 text-[#0F172A] dark:text-zinc-200 hover:border-slate-300 dark:hover:border-white/25'
              }`}
            >
              {/* Mini Dark Preview Swatch */}
              <div className="w-full h-14 rounded-xl bg-[#060709] border border-white/10 p-2 flex flex-col justify-between overflow-hidden">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[var(--accent-color)]" />
                    <span className="w-10 h-1.5 rounded-full bg-white/80" />
                  </div>
                  <Moon className="w-3.5 h-3.5 text-amber-300" />
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <div className="h-4 rounded bg-[#11131c] border border-white/10" />
                  <div className="h-4 rounded bg-[#11131c] border border-white/10" />
                  <div className="h-4 rounded bg-emerald-500/25 border border-emerald-400/40" />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-black uppercase tracking-wide flex items-center gap-1.5">
                    <Moon className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                    Dark Mode
                  </div>
                  <p className={`text-[10px] mt-0.5 ${themeMode === 'dark' ? 'text-zinc-400' : 'text-slate-500 dark:text-zinc-400'}`}>
                    Deep obsidian · Neon accents
                  </p>
                </div>
                {themeMode === 'dark' && (
                  <span className="w-5 h-5 rounded-full bg-[var(--accent-color)] text-white flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}
              </div>
            </button>

            {/* Light Mode Selector Card */}
            <button
              type="button"
              onClick={() => setThemeMode('light')}
              aria-pressed={themeMode === 'light'}
              className={`relative text-left rounded-2xl p-3.5 border-2 transition-all flex flex-col gap-3 cursor-pointer ${
                themeMode === 'light'
                  ? 'border-[var(--accent-color)] bg-white text-[#0F172A] glow-accent-subtle'
                  : 'border-[#E2E8F0] dark:border-white/10 bg-slate-50 dark:bg-zinc-900/70 text-[#0F172A] dark:text-zinc-200 hover:border-slate-300 dark:hover:border-white/25'
              }`}
            >
              {/* Mini Light Preview Swatch */}
              <div className="w-full h-14 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2 flex flex-col justify-between overflow-hidden">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-[var(--accent-color)]" />
                    <span className="w-10 h-1.5 rounded-full bg-[#0F172A]" />
                  </div>
                  <Sun className="w-3.5 h-3.5 text-amber-500" />
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <div className="h-4 rounded bg-white border border-[#E2E8F0]" />
                  <div className="h-4 rounded bg-white border border-[#E2E8F0]" />
                  <div className="h-4 rounded bg-emerald-50 border border-emerald-300" />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-black uppercase tracking-wide flex items-center gap-1.5">
                    <Sun className="w-3.5 h-3.5 text-[var(--accent-color)]" />
                    Light Mode
                  </div>
                  <p className="text-[10px] mt-0.5 text-slate-500 dark:text-zinc-400">
                    Clean daylight · Crisp contrast
                  </p>
                </div>
                {themeMode === 'light' && (
                  <span className="w-5 h-5 rounded-full bg-[var(--accent-color)] text-white flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* MOBILE APP INSTALLATION & APK DOWNLOAD */}
      <div className="mb-6">
        <h3 className="text-xs uppercase font-extrabold tracking-widest text-slate-500 dark:text-zinc-400 mb-2 px-1">
          Mobile App &amp; APK Install
        </h3>
        <PWAInstallButton variant="card" />
      </div>

      {/* 2. CUSTOM ACCENT SECTION */}
      <div className="mb-6">
        <h3 className="text-xs uppercase font-extrabold tracking-widest text-slate-500 dark:text-zinc-400 mb-2 px-1">
          Custom Accent
        </h3>
        
        <div className="cyber-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-4">
            Fine tune your perfect color brightness
          </p>

          <div className="flex items-center gap-4">
            {/* Custom slider with luminous trail */}
            <div className="relative flex-1 flex items-center">
              <input
                type="range"
                min="0.5"
                max="1.5"
                step="0.05"
                value={themeSettings.brightness}
                onChange={(e) => setThemeBrightness(parseFloat(e.target.value))}
                className="w-full h-3 bg-slate-200 dark:bg-zinc-900 rounded-full appearance-none cursor-pointer accent-[var(--accent-color)] glow-accent-subtle"
              />
            </div>

            {/* Glowing Drop Swatch */}
            <div 
              className="w-10 h-10 rounded-2xl bg-slate-900 dark:bg-black border border-[var(--accent-color)] glow-accent flex items-center justify-center shrink-0"
              style={{ color: 'var(--accent-color)' }}
            >
              <Droplet className="w-5 h-5 fill-current" />
            </div>
          </div>
        </div>
      </div>

      {/* 3. THEME COLOURS CAROUSEL */}
      <div className="mb-6">
        <h3 className="text-xs uppercase font-extrabold tracking-widest text-slate-500 dark:text-zinc-400 mb-2 px-1">
          Theme Colours
        </h3>

        <div className="cyber-panel rounded-3xl p-5">
          <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-4">
            Swipe to preview different accent themes
          </p>

          {/* Horizontal scroll cards */}
          <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none">
            {themeList.map(item => {
              const isSelected = themeSettings.accent === item.key;

              return (
                <div
                  key={item.key}
                  onClick={() => setAccentTheme(item.key)}
                  className={`relative w-36 h-48 rounded-2xl p-2 shrink-0 cursor-pointer transition-all overflow-hidden flex flex-col justify-between border-2 ${
                    isSelected
                      ? 'border-[var(--accent-color)] glow-accent scale-[1.02]'
                      : 'border-slate-300 dark:border-white/10 hover:border-slate-400 dark:hover:border-white/30 opacity-85 dark:opacity-70 hover:opacity-100'
                  }`}
                  style={{
                    background: `linear-gradient(180deg, rgba(15,23,42,0.88) 0%, rgba(${THEME_CONFIGS[item.key].rgb}, 0.35) 100%)`
                  }}
                >
                  {/* Selected Checkmark Icon */}
                  <div className="flex justify-start">
                    {isSelected && (
                      <div className="w-6 h-6 rounded-full bg-[var(--accent-color)] text-white flex items-center justify-center glow-accent shadow-md">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </div>
                    )}
                  </div>

                  {/* Cyborg Avatar Art */}
                  <div className="w-24 h-24 mx-auto rounded-full overflow-hidden p-0.5 border border-white/20 bg-black">
                    <img 
                      src={item.avatar} 
                      alt={item.name} 
                      className="w-full h-full object-cover rounded-full"
                      referrerPolicy="no-referrer"
                    />
                  </div>

                  {/* Theme Label */}
                  <div className="text-center pb-1">
                    <span className="text-xs font-black uppercase tracking-wider text-white">
                      {item.name}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4. RISK MANAGEMENT DEFAULTS */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2 px-1">
          <h3 className="text-xs uppercase font-extrabold tracking-widest text-slate-500 dark:text-zinc-400">
            Risk Management Controls
          </h3>
          <button
            onClick={resetDailyRisk}
            className="text-[11px] font-mono text-[var(--accent-color)] hover:underline flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" /> Reset Daily
          </button>
        </div>

        <div className="cyber-panel rounded-3xl p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="text-slate-600 dark:text-zinc-400 block mb-1">Max Daily Loss ($)</label>
              <input
                type="number"
                value={riskSettings.maxDailyLossAmount}
                onChange={(e) => updateRiskSettings({ maxDailyLossAmount: parseFloat(e.target.value) || 0 })}
                className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
              />
            </div>
            <div>
              <label className="text-slate-600 dark:text-zinc-400 block mb-1">Max Daily Profit ($)</label>
              <input
                type="number"
                value={riskSettings.maxDailyProfitTarget}
                onChange={(e) => updateRiskSettings({ maxDailyProfitTarget: parseFloat(e.target.value) || 0 })}
                className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-emerald-600 dark:text-emerald-400 font-mono font-bold outline-none focus:border-[var(--accent-color)]"
              />
            </div>
            <div>
              <label className="text-slate-600 dark:text-zinc-400 block mb-1">Max Daily Drawdown (%)</label>
              <input
                type="number"
                value={riskSettings.maxDailyDrawdownPercent}
                onChange={(e) => updateRiskSettings({ maxDailyDrawdownPercent: parseFloat(e.target.value) || 0 })}
                className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
              />
            </div>
            <div>
              <label className="text-slate-600 dark:text-zinc-400 block mb-1">Max Daily Trades</label>
              <input
                type="number"
                value={riskSettings.maxDailyTrades}
                onChange={(e) => updateRiskSettings({ maxDailyTrades: parseInt(e.target.value) || 0 })}
                className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] dark:border-white/5 space-y-2">
            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span className="text-slate-700 dark:text-zinc-300">Close positions on daily loss hit (Circuit Breaker)</span>
              <input
                type="checkbox"
                checked={riskSettings.closePositionsOnDailyLimit}
                onChange={(e) => updateRiskSettings({ closePositionsOnDailyLimit: e.target.checked })}
                className="w-4 h-4 rounded accent-[var(--accent-color)]"
              />
            </label>
            <div className="flex justify-between text-[11px] text-slate-500 dark:text-zinc-500 font-mono pt-1">
              <span>Broker Timezone: {riskSettings.brokerTimezone}</span>
              <span>Reset: {riskSettings.dailyResetTime}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 5. USER PROFILE & SUBSCRIPTION */}
      <div className="mb-6">
        <h3 className="text-xs uppercase font-extrabold tracking-widest text-slate-500 dark:text-zinc-400 mb-2 px-1">
          Account &amp; License
        </h3>

        <div className="cyber-panel rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs text-slate-500 dark:text-zinc-400">User Identity</span>
              <div className="text-sm font-bold text-[#0F172A] dark:text-white mt-0.5">{user?.name} ({user?.email})</div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-amber-500/15 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 text-xs font-extrabold uppercase border border-amber-500/30">
              {user?.tier} Member
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-900/90 border border-[#E2E8F0] dark:border-white/5 font-mono text-xs">
            <span className="text-slate-500 dark:text-zinc-500 block text-[10px] uppercase font-sans">License Key:</span>
            <span className="text-[var(--accent-color)] font-bold tracking-wide">{user?.licenseKey}</span>
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              onClick={() => showToast('Subscription is active & valid until 2027')}
              className="text-xs text-slate-600 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white"
            >
              Manage Subscription
            </button>
            {confirmSignOut ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setConfirmSignOut(false);
                    showToast('Logged out of SPECTRE AI session');
                  }}
                  className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold"
                >
                  Confirm Sign Out
                </button>
                <button
                  onClick={() => setConfirmSignOut(false)}
                  className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 text-xs"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmSignOut(true)}
                className="flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400 hover:text-red-500 dark:hover:text-red-300 font-semibold"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
