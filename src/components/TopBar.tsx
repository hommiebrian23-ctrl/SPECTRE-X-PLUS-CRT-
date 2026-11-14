import React from 'react';
import { useTrading } from '../context/TradingContext.tsx';
import { ShieldAlert, Zap, Radio, CheckCircle2, AlertTriangle } from 'lucide-react';

export const TopBar: React.FC = () => {
  const { user, activeAccount, toggleTradingMode, setIsEASetupModalOpen } = useTrading();

  return (
    <header className="sticky top-0 z-40 w-full bg-[#060709]/90 backdrop-blur-md border-b border-white/5 px-4 py-2.5">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
        {/* Left: User & Identity */}
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-[var(--accent-color)] glow-accent-subtle bg-black">
              <img 
                src={user?.avatarUrl || '/assets/aistudio/image_20261024-170351__9325d73b.png'} 
                alt="Profile" 
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-black" />
          </div>

          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight text-white">{user?.name || 'Morris'}</span>
              <span className="px-1.5 py-0.2 text-[10px] font-extrabold uppercase tracking-wider rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
                PRO
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
              <span className="truncate max-w-[130px] sm:max-w-[180px]">{activeAccount?.broker || 'Exness MT5'}</span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span className="font-mono text-[10px] text-zinc-500">#{activeAccount?.login || '4085807'}</span>
            </div>
          </div>
        </div>

        {/* Center: Terminal Telemetry Status */}
        <div className="hidden sm:flex items-center gap-3">
          <button 
            onClick={() => setIsEASetupModalOpen(true)}
            className="flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-900/80 border border-white/10 hover:border-[var(--accent-color)] transition-colors text-xs text-zinc-300"
            title="Desktop MT5 EA Bridge Status"
          >
            <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
            <span className="font-mono text-[11px]">MT5 Ping: <strong className="text-white">{activeAccount?.pingMs || 12}ms</strong></span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          </button>
        </div>

        {/* Right: Live / Demo Mode Switch */}
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-zinc-900/90 rounded-full p-1 border border-white/10">
            <button
              onClick={() => toggleTradingMode('DEMO')}
              className={`px-3 py-1 rounded-full text-xs font-semibold tracking-wide transition-all ${
                user?.activeTradingMode === 'DEMO'
                  ? 'bg-amber-500 text-black font-bold shadow-md shadow-amber-500/20'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              DEMO
            </button>
            <button
              onClick={() => toggleTradingMode('LIVE')}
              className={`px-3 py-1 rounded-full text-xs font-semibold tracking-wide transition-all ${
                user?.activeTradingMode === 'LIVE'
                  ? 'bg-[var(--accent-color)] text-white font-bold glow-accent shadow-md shadow-red-600/30'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              LIVE
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
