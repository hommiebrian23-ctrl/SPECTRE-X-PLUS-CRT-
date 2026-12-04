import React, { useEffect, useState } from 'react';
import { Smartphone, Download, X, ShieldCheck, Copy, Check, ExternalLink } from 'lucide-react';
import { useTrading } from '../context/TradingContext.tsx';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

function getSafeDownloadHref(url: string): string | null {
  const trimmed = String(url || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return parsed.toString();
  } catch {
    return null;
  }
  return null;
}

export const ApkDownloadPopup: React.FC = () => {
  const { publicConfig, isApkPopupOpen, setIsApkPopupOpen, setActiveTab, showToast } = useTrading();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [copied, setCopied] = useState(false);

  // Auto-open the download APK popup when visitors open the website link (once per session)
  useEffect(() => {
    if (isInstalled) return;
    if (!publicConfig.mobileRelease.apkPopupEnabled) return;
    try {
      if (sessionStorage.getItem('spectre_apk_popup_dismissed') === '1') return;
    } catch {
      // Ignore storage access restrictions
    }
    const timer = setTimeout(() => {
      setIsApkPopupOpen(true);
    }, 900);
    return () => clearTimeout(timer);
  }, [isInstalled, publicConfig.mobileRelease.apkPopupEnabled, setIsApkPopupOpen]);

  if (!isApkPopupOpen) return null;

  const safeApkHref = getSafeDownloadHref(publicConfig.mobileRelease.apkDownloadUrl);
  const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const dismiss = () => {
    try {
      sessionStorage.setItem('spectre_apk_popup_dismissed', '1');
    } catch {
      // Ignore storage access restrictions
    }
    setIsApkPopupOpen(false);
  };

  const handleInstallPwa = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        dismiss();
        showToast('Installing SPECTRE AI mobile app...');
        return;
      }
    }
    showToast(
      isIOS
        ? 'In Safari, tap Share then "Add to Home Screen" to install.'
        : 'Open browser menu (⋮) and tap "Install app" to add to your phone.'
    );
  };

  const copyShareLink = () => {
    if (!shareUrl) return;
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    showToast('Website link copied');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-md">
      <div className="cyber-panel rounded-3xl w-full max-w-md p-5 shadow-2xl border-[var(--accent-color)]/50 space-y-4 animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E2E8F0] dark:border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 dark:bg-black border-2 border-[var(--accent-color)] glow-accent flex items-center justify-center text-[var(--accent-color)] shrink-0">
              <Smartphone className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black uppercase tracking-tight text-[#0F172A] dark:text-white">
                  Get SPECTRE AI Mobile APK
                </h2>
                <span className="px-1.5 py-0.5 rounded bg-[var(--accent-color)]/15 dark:bg-[var(--accent-color)]/20 border border-[var(--accent-color)]/40 text-[10px] font-mono font-bold text-[var(--accent-color)]">
                  v{publicConfig.mobileRelease.apkVersion || '1.0.0'}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
                Install on your Android phone for full-screen mobile trading
              </p>
            </div>
          </div>

          <button
            onClick={dismiss}
            className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white"
            aria-label="Close APK popup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Highlights */}
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-900/75 border border-[#E2E8F0] dark:border-white/10 text-xs text-slate-700 dark:text-zinc-300 space-y-2">
          <p className="leading-relaxed">
            {publicConfig.mobileRelease.releaseNotes ||
              'Direct mobile app installation connected to Cloud Broker APIs — no Windows PC bridge required.'}
          </p>
          <div className="flex items-center gap-2 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Powered by {publicConfig.providerLabel} (Cloud API)</span>
          </div>
        </div>

        {/* Primary Download / Install Actions */}
        <div className="space-y-2.5">
          {safeApkHref ? (
            <a
              href={safeApkHref}
              download="spectre-ai-trading.apk"
              onClick={() => {
                showToast('Downloading SPECTRE AI Android APK...');
                dismiss();
              }}
              className="w-full py-3.5 px-4 rounded-2xl bg-[var(--accent-color)] text-white font-black text-xs uppercase tracking-wider glow-accent hover:brightness-110 transition-all flex items-center justify-center gap-2 shadow-xl"
            >
              <Download className="w-4 h-4" />
              Download Android APK File (.apk)
            </a>
          ) : (
            <button
              type="button"
              onClick={handleInstallPwa}
              className="w-full py-3.5 px-4 rounded-2xl bg-[var(--accent-color)] text-white font-black text-xs uppercase tracking-wider glow-accent hover:brightness-110 transition-all flex items-center justify-center gap-2 shadow-xl"
            >
              <Download className="w-4 h-4" />
              {isIOS ? 'Install on iPhone (Safari)' : 'Install Mobile App Now'}
            </button>
          )}

          {safeApkHref && !isInstalled && (
            <button
              type="button"
              onClick={handleInstallPwa}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-100 dark:bg-zinc-900 hover:bg-slate-200 dark:hover:bg-zinc-800 border border-[#E2E8F0] dark:border-white/10 text-[#0F172A] dark:text-zinc-200 font-bold text-xs uppercase flex items-center justify-center gap-2"
            >
              <Smartphone className="w-4 h-4 text-[var(--accent-color)]" />
              {isIOS ? 'iPhone / iPad Home Screen Install' : 'Or Install Instant Web App (No Sideload)'}
            </button>
          )}

          {!safeApkHref && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-black/60 border border-[#E2E8F0] dark:border-white/10 text-[11px] text-slate-600 dark:text-zinc-400 space-y-1.5">
              <p>
                <strong className="text-[#0F172A] dark:text-zinc-200">Admin:</strong> Push this repo to GitHub to auto-build your signed{' '}
                <code className="font-mono text-[#0F172A] dark:text-zinc-200">.apk</code> release, then paste the GitHub Release URL in the Admin Console to enable direct <code className="font-mono text-[#0F172A] dark:text-zinc-200">.apk</code> downloads here.
              </p>
              <button
                type="button"
                onClick={() => {
                  dismiss();
                  setActiveTab('admin');
                }}
                className="text-[var(--accent-color)] font-bold hover:underline inline-flex items-center gap-1"
              >
                Link GitHub APK in Admin Console <ExternalLink className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        {/* Shareable Website URL */}
        <div className="pt-2 border-t border-[#E2E8F0] dark:border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="text-[10px] uppercase font-bold text-slate-500 dark:text-zinc-500 shrink-0">Share Link:</span>
            <span className="text-[11px] font-mono text-slate-700 dark:text-zinc-300 truncate">{shareUrl}</span>
          </div>
          <button
            type="button"
            onClick={copyShareLink}
            className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-[#0F172A] dark:text-white text-[11px] font-semibold flex items-center gap-1 shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
    </div>
  );
};
