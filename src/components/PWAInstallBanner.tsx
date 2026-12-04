import React, { useState } from 'react';
import { Smartphone, Download, Copy, Check, WifiOff } from 'lucide-react';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall.ts';
import { useTrading } from '../context/TradingContext.tsx';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'card' }> = ({ variant = 'compact' }) => {
  const { isInstalled } = usePWAInstall();
  const { publicConfig, setIsApkPopupOpen } = useTrading();
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (isInstalled && variant === 'compact') {
    return null;
  }

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const hasDirectApk = Boolean(publicConfig.mobileRelease.apkDownloadUrl);

  const copyUrl = () => {
    if (!appUrl) return;
    navigator.clipboard.writeText(appUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  if (variant === 'compact') {
    return (
      <button
        onClick={() => setIsApkPopupOpen(true)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[var(--accent-color)]/10 dark:bg-[var(--accent-color)]/15 border border-[var(--accent-color)]/60 hover:bg-[var(--accent-color)] text-[#0F172A] dark:text-white hover:text-white text-[11px] font-bold transition-all whitespace-nowrap shrink-0"
        title="Download Android APK or Install Mobile App"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">{hasDirectApk ? 'Get APK' : 'Install App'}</span>
      </button>
    );
  }

  return (
    <div className="cyber-panel rounded-3xl p-5 space-y-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-slate-900 dark:bg-black border border-[var(--accent-color)] glow-accent-subtle flex items-center justify-center text-[var(--accent-color)] shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-black uppercase tracking-tight text-[#0F172A] dark:text-white">
              Mobile App &amp; Android APK
            </h3>
            <p className="text-xs text-slate-600 dark:text-zinc-400">
              {hasDirectApk
                ? `Direct Android APK v${publicConfig.mobileRelease.apkVersion} ready for download`
                : 'Share this website link — visitors get an instant mobile APK / app install popup'}
            </p>
          </div>
        </div>
      </div>

      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-black/70 border border-[#E2E8F0] dark:border-white/10 flex items-center justify-between gap-2 font-mono text-[11px] text-slate-700 dark:text-zinc-300">
        <span className="truncate">{appUrl}</span>
        <button
          onClick={copyUrl}
          className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-[#0F172A] dark:text-white font-sans font-semibold text-[11px] flex items-center gap-1 shrink-0"
        >
          {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          {copiedUrl ? 'Copied' : 'Copy Link'}
        </button>
      </div>

      <button
        onClick={() => setIsApkPopupOpen(true)}
        className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent-color)] text-white font-bold text-xs uppercase tracking-wider glow-accent hover:brightness-110 flex items-center justify-center gap-2"
      >
        <Download className="w-4 h-4" />
        Open Mobile APK Download Popup
      </button>
    </div>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-full bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-black shadow-lg">
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline Mode — Cached UI Active</span>
    </div>
  );
};
