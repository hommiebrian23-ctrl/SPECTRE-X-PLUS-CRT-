import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext.tsx';
import { X, Download, Copy, Check, ExternalLink, ShieldCheck, Terminal, AlertTriangle } from 'lucide-react';

export const EASetupModal: React.FC = () => {
  const { isEASetupModalOpen, setIsEASetupModalOpen, downloadEAScript, user, activeAccount, showToast } = useTrading();
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (!isEASetupModalOpen) return null;

  const appHostUrl = window.location.origin;

  const copyToClipboard = (text: string, type: 'key' | 'url') => {
    navigator.clipboard.writeText(text);
    if (type === 'key') {
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } else {
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    }
    showToast('Copied to clipboard');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
      <div className="cyber-panel rounded-3xl w-full max-w-lg p-5 max-h-[90vh] flex flex-col shadow-2xl border-white/20">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Terminal className="w-5 h-5 text-[var(--accent-color)]" />
            <div>
              <h2 className="text-base font-black uppercase tracking-tight text-white">
                Windows MT5 Desktop Bridge EA
              </h2>
              <p className="text-xs text-zinc-400">Run trades remotely from mobile on any MT5 terminal</p>
            </div>
          </div>
          <button 
            onClick={() => setIsEASetupModalOpen(false)}
            className="p-2 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="mt-4 flex-1 overflow-y-auto space-y-4 pr-1 text-xs">
          {/* Step 1: Download EA */}
          <div className="p-3.5 rounded-2xl bg-zinc-900/80 border border-white/10 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-extrabold uppercase text-white tracking-wide">
                1. Download MQL5 Expert Advisor
              </span>
              <span className="text-[10px] font-mono text-emerald-400 font-bold">v2.50 Ready</span>
            </div>
            <p className="text-zinc-400">
              Download the pre-configured MQL5 file and place it in your MT5 folder: <code className="text-zinc-300 font-mono">MQL5/Experts/</code>.
            </p>
            <button
              onClick={downloadEAScript}
              className="w-full py-2.5 rounded-xl bg-[var(--accent-color)] text-white font-bold text-xs uppercase flex items-center justify-center gap-2 glow-accent hover:brightness-110"
            >
              <Download className="w-4 h-4" />
              Download Spectre_Bridge_EA.mq5
            </button>
          </div>

          {/* Step 2: Allow WebRequest in MT5 */}
          <div className="p-3.5 rounded-2xl bg-zinc-900/80 border border-white/10 space-y-2">
            <span className="font-extrabold uppercase text-white tracking-wide block">
              2. Enable WebRequest in MT5 Desktop
            </span>
            <p className="text-zinc-400">
              In MetaTrader 5 on Windows/VPS, go to:
              <br />
              <strong className="text-zinc-200">Tools → Options → Expert Advisors</strong>
              <br />
              Check <strong>"Allow WebRequest for listed URL"</strong> and add:
            </p>
            <div className="flex items-center justify-between p-2 rounded-xl bg-black border border-white/10 font-mono text-zinc-200">
              <span className="truncate">{appHostUrl}</span>
              <button
                onClick={() => copyToClipboard(appHostUrl, 'url')}
                className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-white shrink-0 ml-2"
                title="Copy URL"
              >
                {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Step 3: Authorization Key */}
          <div className="p-3.5 rounded-2xl bg-zinc-900/80 border border-white/10 space-y-2">
            <span className="font-extrabold uppercase text-white tracking-wide block">
              3. Enter License Key into EA Inputs
            </span>
            <div className="flex items-center justify-between p-2 rounded-xl bg-black border border-white/10 font-mono text-[var(--accent-color)] font-bold">
              <span className="truncate">{user?.licenseKey}</span>
              <button
                onClick={() => copyToClipboard(user?.licenseKey || '', 'key')}
                className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-white shrink-0 ml-2"
                title="Copy License Key"
              >
                {copiedKey ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Step 4: Verification */}
          <div className="p-3.5 rounded-2xl bg-zinc-900/50 border border-white/5 space-y-1.5 text-zinc-400">
            <div className="flex items-center gap-1.5 text-emerald-400 font-bold">
              <ShieldCheck className="w-4 h-4" /> 4. Live Telemetry Verification
            </div>
            <p>
              Once attached to any chart with "Algo Trading" enabled, the terminal status in this mobile app will immediately display your live balance, ping, and position book.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-4 pt-3 border-t border-white/10 flex justify-end">
          <button
            onClick={() => setIsEASetupModalOpen(false)}
            className="px-6 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white uppercase"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
