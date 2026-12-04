import React from 'react';
import { useTrading } from '../../context/TradingContext.tsx';
import { AlertTriangle, ShieldAlert, CheckCircle2, X } from 'lucide-react';

export const LiveTradingWarningModal: React.FC = () => {
  const { isLiveWarningModalOpen, setIsLiveWarningModalOpen, updateUser, showToast } = useTrading();

  if (!isLiveWarningModalOpen) return null;

  const handleAuthorize = async () => {
    await updateUser({
      liveTradingAuthorized: true,
      activeTradingMode: 'LIVE'
    });
    setIsLiveWarningModalOpen(false);
    showToast('Live trading authorized. Live execution mode activated.');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/85 backdrop-blur-md">
      <div className="cyber-panel rounded-3xl w-full max-w-md p-6 shadow-2xl border-red-300 dark:border-red-500/40 glow-border">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/80 border border-red-300 dark:border-red-500/60 flex items-center justify-center text-red-600 dark:text-red-500 shrink-0 glow-accent">
            <AlertTriangle className="w-7 h-7" />
          </div>

          <div>
            <h2 className="text-lg font-black uppercase tracking-tight text-[#0F172A] dark:text-white">
              Live Money Trading Risk
            </h2>
            <p className="text-xs text-red-600 dark:text-red-400 font-semibold mt-0.5">
              Strict Real-Broker Execution Authorization
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3 text-xs text-slate-700 dark:text-zinc-300 leading-relaxed bg-slate-50 dark:bg-black/50 p-3.5 rounded-2xl border border-[#E2E8F0] dark:border-white/5">
          <p>
            You are switching from <strong className="text-[#0F172A] dark:text-white">DEMO</strong> to <strong className="text-[#0F172A] dark:text-white">LIVE REAL-MONEY TRADING</strong>.
          </p>
          <ul className="list-disc pl-4 space-y-1.5 text-slate-600 dark:text-zinc-400">
            <li>Orders dispatched by CRT, Straddle, and EMA robots will execute on your connected live MT5 broker account.</li>
            <li>Real capital will be at risk. Market slippage, broker spreads, and margin calls may apply.</li>
            <li>Daily drawdown limits (Circuit Breaker) will actively block orders if your risk threshold is hit.</li>
          </ul>
        </div>

        <div className="mt-5 pt-3 border-t border-[#E2E8F0] dark:border-white/10 flex items-center justify-end gap-3">
          <button
            onClick={() => setIsLiveWarningModalOpen(false)}
            className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-300 transition-colors"
          >
            Stay on Demo
          </button>
          <button
            onClick={handleAuthorize}
            className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs uppercase tracking-wider glow-accent shadow-lg shadow-red-600/20 dark:shadow-red-950/50"
          >
            I Authorize Live Trading
          </button>
        </div>
      </div>
    </div>
  );
};
