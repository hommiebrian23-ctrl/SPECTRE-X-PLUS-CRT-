import React, { useState, useEffect } from 'react';
import { useTrading } from '../context/TradingContext.tsx';
import type { BrokerApiConfig, BrokerApiProvider, MobileReleaseConfig } from '../types/index.ts';
import {
  Shield,
  Lock,
  Unlock,
  Cloud,
  Key,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Smartphone,
  Github,
  Save,
  LogOut,
  Trash2,
  Eye,
  EyeOff,
} from 'lucide-react';

const PROVIDER_CARDS: {
  id: BrokerApiProvider;
  title: string;
  subtitle: string;
  badge: string;
}[] = [
  {
    id: 'tickerall',
    title: 'TickerAll API',
    subtitle: 'tickerall.com/dashboard/accounts · Hosted MT4/MT5 Cloud',
    badge: 'DEFAULT',
  },
  {
    id: 'metaapi',
    title: 'MetaApi Cloud',
    subtitle: 'app.metaapi.cloud · Provisioning + Client REST',
    badge: 'CLOUD MT5',
  },
  {
    id: 'custom',
    title: 'Custom REST API',
    subtitle: 'Any external HTTPS broker API endpoint & header',
    badge: 'FLEXIBLE',
  },
];

export const AdminView: React.FC = () => {
  const { adminToken, setAdminToken, refreshAllData, refreshPublicConfig, showToast, setIsApkPopupOpen } = useTrading();

  const [authLoading, setAuthLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [usesEnvPasscode, setUsesEnvPasscode] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [presets, setPresets] = useState<Record<BrokerApiProvider, Partial<BrokerApiConfig>> | null>(null);
  const [brokerApi, setBrokerApi] = useState<BrokerApiConfig | null>(null);
  const [mobileRelease, setMobileRelease] = useState<MobileReleaseConfig>({
    apkDownloadUrl: '',
    githubRepoUrl: '',
    apkVersion: '1.0.0',
    apkPopupEnabled: true,
    releaseNotes: '',
  });
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string; latencyMs?: number } | null>(null);

  const fetchAuthStatus = async (tokenOverride?: string | null) => {
    setAuthLoading(true);
    try {
      const tok = tokenOverride !== undefined ? tokenOverride : adminToken;
      const res = await fetch('/api/admin/auth-status', {
        headers: tok ? { Authorization: `Bearer ${tok}` } : {},
      });
      const d = await res.json();
      if (d.success) {
        setNeedsSetup(Boolean(d.needsSetup));
        setUsesEnvPasscode(Boolean(d.usesEnvPasscode));
        if (d.authenticated && tok) {
          await loadAdminConfig(tok);
        } else if (tok && !d.authenticated) {
          setAdminToken(null);
        }
      }
    } catch {
      setAuthError('Unable to reach server admin status.');
    } finally {
      setAuthLoading(false);
    }
  };

  const loadAdminConfig = async (token: string) => {
    const res = await fetch('/api/admin/config', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      setAdminToken(null);
      return;
    }
    const d = await res.json();
    if (d.success) {
      setBrokerApi(d.brokerApi);
      setMobileRelease(d.mobileRelease);
      if (d.presets) setPresets(d.presets);
    }
  };

  useEffect(() => {
    fetchAuthStatus();
  }, []);

  const handleAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (passcodeInput.trim().length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }
    if (passcodeInput !== confirmPasscode) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput.trim() }),
      });
      const d = await res.json();
      if (res.ok && d.success && d.token) {
        setAdminToken(d.token);
        setNeedsSetup(false);
        setPasscodeInput('');
        setConfirmPasscode('');
        await loadAdminConfig(d.token);
        showToast('Admin password claimed & Admin Console unlocked');
      } else {
        setAuthError(d.error || 'Could not initialize admin password.');
      }
    } catch {
      setAuthError('Network error while setting admin password.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput.trim() }),
      });
      const d = await res.json();
      if (res.ok && d.success && d.token) {
        setAdminToken(d.token);
        setPasscodeInput('');
        await loadAdminConfig(d.token);
        showToast('Admin Console unlocked');
      } else {
        setAuthError(d.error || 'Invalid admin password.');
      }
    } catch {
      setAuthError('Network error while authenticating.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (adminToken) {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      }).catch(() => {});
    }
    setAdminToken(null);
    setBrokerApi(null);
    setTestResult(null);
    showToast('Admin session locked');
  };

  const handleSelectProvider = (provider: BrokerApiProvider) => {
    if (!brokerApi) return;
    const preset = presets?.[provider];
    setBrokerApi({
      ...brokerApi,
      provider,
      providerLabel: preset?.providerLabel || brokerApi.providerLabel,
      dashboardUrl: preset?.dashboardUrl || brokerApi.dashboardUrl,
      baseUrl: preset?.baseUrl || brokerApi.baseUrl,
      clientApiUrl: preset?.clientApiUrl || '',
      accountsEndpoint: preset?.accountsEndpoint || brokerApi.accountsEndpoint,
      sessionsEndpoint: preset?.sessionsEndpoint || brokerApi.sessionsEndpoint,
      positionsEndpoint: preset?.positionsEndpoint || brokerApi.positionsEndpoint,
      ordersEndpoint: preset?.ordersEndpoint || brokerApi.ordersEndpoint,
      authHeaderName: preset?.authHeaderName || brokerApi.authHeaderName,
      authPrefix: preset?.authPrefix ?? brokerApi.authPrefix,
    });
    setTestResult(null);
  };

  const handleSaveConfig = async (clearKey = false) => {
    if (!adminToken || !brokerApi) return;
    setSaving(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/admin/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          brokerApi,
          apiKey: clearKey ? undefined : apiKeyInput.trim() || undefined,
          clearApiKey: clearKey,
          mobileRelease,
        }),
      });
      const d = await res.json();
      if (res.status === 401) {
        setAdminToken(null);
        showToast('Admin session expired. Sign in again.');
        return;
      }
      if (res.ok && d.success) {
        setBrokerApi(d.brokerApi);
        setMobileRelease(d.mobileRelease);
        setApiKeyInput('');
        await refreshPublicConfig();
        await refreshAllData();
        showToast(clearKey ? 'API key cleared' : `Saved ${d.brokerApi.providerLabel} & APK release settings`);
      } else {
        setTestResult({ ok: false, message: d.error || 'Failed to save settings' });
        showToast(d.error || 'Failed to save settings');
      }
    } catch {
      showToast('Network error saving admin configuration');
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (!adminToken) return;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/admin/test-connection', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const d = await res.json();
      if (res.status === 401) {
        setAdminToken(null);
        return;
      }
      if (d.brokerApi) setBrokerApi(d.brokerApi);
      setTestResult({
        ok: Boolean(d.success),
        message: d.message || (d.success ? 'Connected successfully' : 'Connection failed'),
        latencyMs: d.latencyMs,
      });
      await refreshAllData();
    } catch {
      setTestResult({ ok: false, message: 'Network error testing cloud broker API.' });
    } finally {
      setTesting(false);
    }
  };

  const autofillGithubApkLink = () => {
    const cleanRepo = mobileRelease.githubRepoUrl.trim().replace(/\/+$/, '').replace(/\.git$/, '');
    if (!cleanRepo.startsWith('https://github.com/')) {
      showToast('Enter a valid https://github.com/owner/repo URL first');
      return;
    }
    setMobileRelease(prev => ({
      ...prev,
      apkDownloadUrl: `${cleanRepo}/releases/latest/download/spectre-ai-trading.apk`,
    }));
    showToast('Filled latest GitHub Releases APK download URL');
  };

  if (authLoading) {
    return (
      <div className="pb-28 pt-12 max-w-xl mx-auto px-4 text-center text-xs text-slate-500 dark:text-zinc-400">
        Verifying admin access status...
      </div>
    );
  }

  // Locked State: First-Run Setup OR Admin Login
  if (!adminToken || !brokerApi) {
    return (
      <div className="pb-28 pt-6 max-w-md mx-auto px-4">
        <div className="cyber-panel rounded-3xl p-6 space-y-5 border-[var(--accent-color)]/40">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 dark:bg-black border border-[var(--accent-color)] glow-accent-subtle flex items-center justify-center text-[var(--accent-color)]">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-black uppercase tracking-tight text-[#0F172A] dark:text-white">
                {needsSetup ? 'Claim Admin Console' : 'Admin Console Lock'}
              </h1>
              <p className="text-xs text-slate-600 dark:text-zinc-400">
                {needsSetup
                  ? 'Set your first-run admin password to manage Broker APIs & APK links'
                  : 'Enter your server-verified admin password to switch APIs or APK settings'}
              </p>
            </div>
          </div>

          {needsSetup ? (
            <form onSubmit={handleAdminSetup} className="space-y-3.5 text-xs">
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-[11px] leading-relaxed">
                No <code className="font-mono text-amber-700 dark:text-amber-300">ADMIN_PASSCODE</code> secret is set yet. Claim a password now for preview, or set <code className="font-mono text-amber-700 dark:text-amber-300">ADMIN_PASSCODE</code> in Secrets before sharing publicly.
              </div>
              <div>
                <label className="text-slate-600 dark:text-zinc-400 block mb-1">New Admin Password (min 6 chars)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={passcodeInput}
                  onChange={e => setPasscodeInput(e.target.value)}
                  placeholder="Create strong admin password"
                  className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3.5 py-2.5 text-[#0F172A] dark:text-white outline-none focus:border-[var(--accent-color)]"
                />
              </div>
              <div>
                <label className="text-slate-600 dark:text-zinc-400 block mb-1">Confirm Admin Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPasscode}
                  onChange={e => setConfirmPasscode(e.target.value)}
                  placeholder="Re-enter admin password"
                  className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3.5 py-2.5 text-[#0F172A] dark:text-white outline-none focus:border-[var(--accent-color)]"
                />
              </div>
              {authError && (
                <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 text-red-700 dark:text-red-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
                  <span>{authError}</span>
                </div>
              )}
              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-2.5 rounded-xl bg-[var(--accent-color)] text-white font-black uppercase tracking-wider glow-accent hover:brightness-110 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <Unlock className="w-4 h-4" />
                {authSubmitting ? 'Securing Admin...' : 'Claim & Open Admin Console'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAdminLogin} className="space-y-3.5 text-xs">
              <div>
                <label className="text-slate-600 dark:text-zinc-400 block mb-1">Admin Password</label>
                <input
                  type="password"
                  required
                  value={passcodeInput}
                  onChange={e => setPasscodeInput(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3.5 py-2.5 text-[#0F172A] dark:text-white outline-none focus:border-[var(--accent-color)]"
                />
              </div>
              {usesEnvPasscode && (
                <p className="text-[11px] text-slate-500 dark:text-zinc-500">
                  Verified against server-side <code className="font-mono text-slate-700 dark:text-zinc-300">ADMIN_PASSCODE</code> secret.
                </p>
              )}
              {authError && (
                <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 text-red-700 dark:text-red-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
                  <span>{authError}</span>
                </div>
              )}
              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-2.5 rounded-xl bg-[var(--accent-color)] text-white font-black uppercase tracking-wider glow-accent hover:brightness-110 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <Lock className="w-4 h-4" />
                {authSubmitting ? 'Verifying...' : 'Unlock Admin Console'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="pb-28 pt-2 max-w-4xl mx-auto px-4 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-[#0F172A] dark:text-white flex items-center gap-2">
            <Shield className="w-6 h-6 text-[var(--accent-color)]" />
            Admin Control Center
          </h1>
          <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
            Switch cloud broker API providers (TickerAll, MetaApi, Custom API) &amp; manage GitHub Mobile APK distribution.
          </p>
        </div>

        <button
          onClick={handleLogout}
          className="self-start sm:self-auto flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 border border-[#E2E8F0] dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-300"
        >
          <LogOut className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
          Lock Admin
        </button>
      </div>

      {/* SECTION 1: CLOUD BROKER API PROVIDER */}
      <div className="cyber-panel rounded-3xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0] dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <Cloud className="w-5 h-5 text-[var(--accent-color)]" />
            <div>
              <h2 className="text-base font-black uppercase tracking-tight text-[#0F172A] dark:text-white">
                Cloud Broker API Provider
              </h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400">
                Direct HTTPS broker connectivity — no Windows PC or MQL5 desktop bridge needed.
              </p>
            </div>
          </div>

          {(() => {
            let safeDash = 'https://tickerall.com/dashboard/accounts';
            try {
              const u = new URL(brokerApi.dashboardUrl);
              if (u.protocol === 'https:') safeDash = u.toString();
            } catch {
              // Keep safe default
            }
            return (
              <a
                href={safeDash}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-900 hover:bg-slate-200 dark:hover:bg-zinc-800 border border-[#E2E8F0] dark:border-white/10 text-xs font-bold text-[#0F172A] dark:text-zinc-200"
              >
                Open Provider Dashboard
                <ExternalLink className="w-3.5 h-3.5 text-[var(--accent-color)]" />
              </a>
            );
          })()}
        </div>

        {/* Provider Selector Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {PROVIDER_CARDS.map(card => {
            const active = brokerApi.provider === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => handleSelectProvider(card.id)}
                className={`text-left p-4 rounded-2xl border transition-all ${
                  active
                    ? 'bg-[var(--accent-color)]/10 dark:bg-[var(--accent-color)]/15 border-[var(--accent-color)] glow-accent-subtle'
                    : 'bg-slate-50 dark:bg-zinc-900/70 border-[#E2E8F0] dark:border-white/10 hover:border-slate-300 dark:hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-sm font-black text-[#0F172A] dark:text-white uppercase">{card.title}</span>
                  <span
                    className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded ${
                      active
                        ? 'bg-[var(--accent-color)] text-white'
                        : 'bg-slate-200 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400'
                    }`}
                  >
                    {card.badge}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-zinc-400 leading-snug">{card.subtitle}</p>
              </button>
            );
          })}
        </div>

        {/* Provider Endpoints & Key Configuration */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div>
            <label className="text-slate-600 dark:text-zinc-400 block mb-1">Provider Display Name</label>
            <input
              type="text"
              value={brokerApi.providerLabel}
              onChange={e => setBrokerApi({ ...brokerApi, providerLabel: e.target.value })}
              className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white outline-none focus:border-[var(--accent-color)]"
            />
          </div>

          <div>
            <label className="text-slate-600 dark:text-zinc-400 block mb-1">Accounts Dashboard URL</label>
            <input
              type="url"
              value={brokerApi.dashboardUrl}
              onChange={e => setBrokerApi({ ...brokerApi, dashboardUrl: e.target.value })}
              placeholder="https://tickerall.com/dashboard/accounts"
              className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
            />
          </div>

          <div>
            <label className="text-slate-600 dark:text-zinc-400 block mb-1">REST API Base URL (HTTPS only)</label>
            <input
              type="url"
              value={brokerApi.baseUrl}
              onChange={e => setBrokerApi({ ...brokerApi, baseUrl: e.target.value })}
              placeholder="https://api.tickerall.com"
              className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
            />
          </div>

          {brokerApi.provider === 'metaapi' ? (
            <div>
              <label className="text-slate-600 dark:text-zinc-400 block mb-1">MetaApi Client Region URL</label>
              <input
                type="url"
                value={brokerApi.clientApiUrl || ''}
                onChange={e => setBrokerApi({ ...brokerApi, clientApiUrl: e.target.value })}
                placeholder="https://mt-client-api-v1.london.agiliumtrade.ai"
                className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
              />
            </div>
          ) : (
            <div>
              <label className="text-slate-600 dark:text-zinc-400 block mb-1">Accounts Endpoint Path</label>
              <input
                type="text"
                value={brokerApi.accountsEndpoint}
                onChange={e => setBrokerApi({ ...brokerApi, accountsEndpoint: e.target.value })}
                placeholder="/v1/accounts"
                className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
              />
            </div>
          )}

          <div>
            <label className="text-slate-600 dark:text-zinc-400 block mb-1">Positions Endpoint Path</label>
            <input
              type="text"
              value={brokerApi.positionsEndpoint}
              onChange={e => setBrokerApi({ ...brokerApi, positionsEndpoint: e.target.value })}
              placeholder="/v1/accounts/{accountId}/positions"
              className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-slate-600 dark:text-zinc-400 block mb-1">Auth Header</label>
              <input
                type="text"
                value={brokerApi.authHeaderName}
                onChange={e => setBrokerApi({ ...brokerApi, authHeaderName: e.target.value })}
                placeholder="Authorization"
                className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none"
              />
            </div>
            <div>
              <label className="text-slate-600 dark:text-zinc-400 block mb-1">Header Prefix</label>
              <input
                type="text"
                value={brokerApi.authPrefix}
                onChange={e => setBrokerApi({ ...brokerApi, authPrefix: e.target.value })}
                placeholder="Bearer "
                className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none"
              />
            </div>
          </div>
        </div>

        {/* Server-Side API Key Input */}
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-black/60 border border-[#E2E8F0] dark:border-white/10 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Key className="w-4 h-4 text-[var(--accent-color)]" />
              <span className="font-bold text-[#0F172A] dark:text-white uppercase">Server-Side API Key / Token</span>
            </div>
            {brokerApi.hasApiKey ? (
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400 font-mono text-[11px]">
                Configured: {brokerApi.maskedApiKey}
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 font-mono text-[11px]">
                Not Configured
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type={showApiKey ? 'text' : 'password'}
                value={apiKeyInput}
                onChange={e => setApiKeyInput(e.target.value)}
                placeholder={
                  brokerApi.provider === 'tickerall'
                    ? 'Paste TickerAll API key (e.g. cf_api_...)'
                    : brokerApi.provider === 'metaapi'
                      ? 'Paste MetaApi auth-token'
                      : 'Paste provider API key / bearer token'
                }
                className="w-full bg-white dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl pl-3 pr-10 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
              />
              <button
                type="button"
                onClick={() => setShowApiKey(!showApiKey)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white"
                title={showApiKey ? 'Hide key' : 'Show key'}
              >
                {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {brokerApi.hasApiKey && (
              <button
                type="button"
                onClick={() => handleSaveConfig(true)}
                className="px-3 py-2 rounded-xl bg-red-50 dark:bg-red-950/60 hover:bg-red-100 dark:hover:bg-red-900 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 font-semibold flex items-center gap-1"
                title="Clear stored API key"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>

          <label className="flex items-center justify-between pt-1 cursor-pointer">
            <div>
              <span className="text-[#0F172A] dark:text-zinc-200 font-semibold block">Demo-Only Testing Mode</span>
              <span className="text-[11px] text-slate-500 dark:text-zinc-500">
                When enabled, only DEMO accounts fetched from {brokerApi.providerLabel} are loaded for safe testing.
              </span>
            </div>
            <input
              type="checkbox"
              checked={brokerApi.demoOnlyTesting}
              onChange={e => setBrokerApi({ ...brokerApi, demoOnlyTesting: e.target.checked })}
              className="w-4 h-4 rounded accent-[var(--accent-color)]"
            />
          </label>
        </div>

        {/* Test Result Feedback */}
        {testResult && (
          <div
            className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 ${
              testResult.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-500/40 text-red-900 dark:text-red-200'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            )}
            <div>
              <p className="font-semibold">{testResult.message}</p>
              {testResult.latencyMs ? (
                <p className="text-[11px] opacity-80 font-mono mt-0.5">Latency: {testResult.latencyMs}ms</p>
              ) : null}
            </div>
          </div>
        )}

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveConfig(false)}
            className="px-5 py-2.5 rounded-xl bg-[var(--accent-color)] text-white font-bold text-xs uppercase tracking-wider glow-accent hover:brightness-110 disabled:opacity-50 flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Provider Config'}
          </button>

          <button
            type="button"
            disabled={testing}
            onClick={handleTestConnection}
            className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-zinc-900 hover:bg-slate-200 dark:hover:bg-zinc-800 border border-[#E2E8F0] dark:border-white/15 text-[#0F172A] dark:text-white font-bold text-xs uppercase flex items-center gap-2 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 text-emerald-600 dark:text-emerald-400 ${testing ? 'animate-spin' : ''}`} />
            {testing ? 'Fetching Accounts...' : 'Test & Sync Demo Accounts'}
          </button>
        </div>
      </div>

      {/* SECTION 2: GITHUB WEBSITE & MOBILE APK POPUP RELEASE */}
      <div className="cyber-panel rounded-3xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0] dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-5 h-5 text-[var(--accent-color)]" />
            <div>
              <h2 className="text-base font-black uppercase tracking-tight text-[#0F172A] dark:text-white">
                GitHub &amp; Mobile APK Download Popup
              </h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400">
                Configure the popup button shown when visitors open your shared website link on mobile.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsApkPopupOpen(true)}
            className="self-start sm:self-auto px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-zinc-900 hover:bg-slate-200 dark:hover:bg-zinc-800 border border-[#E2E8F0] dark:border-white/10 text-xs font-bold text-[#0F172A] dark:text-zinc-200"
          >
            Preview Download Popup
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div className="sm:col-span-2">
            <label className="text-slate-600 dark:text-zinc-400 block mb-1 flex items-center gap-1.5">
              <Github className="w-3.5 h-3.5" />
              GitHub Repository URL
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={mobileRelease.githubRepoUrl}
                onChange={e => setMobileRelease({ ...mobileRelease, githubRepoUrl: e.target.value })}
                placeholder="https://github.com/your-username/spectre-ai-trading"
                className="flex-1 bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
              />
              <button
                type="button"
                onClick={autofillGithubApkLink}
                className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-[#0F172A] dark:text-white font-semibold shrink-0"
              >
                Use Releases APK
              </button>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="text-slate-600 dark:text-zinc-400 block mb-1">Direct Android APK Download URL (.apk)</label>
            <input
              type="text"
              value={mobileRelease.apkDownloadUrl}
              onChange={e => setMobileRelease({ ...mobileRelease, apkDownloadUrl: e.target.value })}
              placeholder="https://github.com/your-username/spectre-ai-trading/releases/latest/download/spectre-ai-trading.apk"
              className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
            />
            <p className="text-[11px] text-slate-500 dark:text-zinc-500 mt-1">
              Push this repo to GitHub and run the included <code className="font-mono text-slate-700 dark:text-zinc-300">Build Android APK</code> workflow to auto-publish your signed <code className="font-mono text-slate-700 dark:text-zinc-300">.apk</code> to GitHub Releases.
            </p>
          </div>

          <div>
            <label className="text-slate-600 dark:text-zinc-400 block mb-1">APK Version Label</label>
            <input
              type="text"
              value={mobileRelease.apkVersion}
              onChange={e => setMobileRelease({ ...mobileRelease, apkVersion: e.target.value })}
              placeholder="1.0.0"
              className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none"
            />
          </div>

          <div className="flex items-center">
            <label className="flex items-center justify-between w-full p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-900/70 border border-[#E2E8F0] dark:border-white/10 cursor-pointer">
              <span className="text-[#0F172A] dark:text-zinc-200 font-semibold">Show APK Download Popup on Website Visit</span>
              <input
                type="checkbox"
                checked={mobileRelease.apkPopupEnabled}
                onChange={e => setMobileRelease({ ...mobileRelease, apkPopupEnabled: e.target.checked })}
                className="w-4 h-4 rounded accent-[var(--accent-color)]"
              />
            </label>
          </div>

          <div className="sm:col-span-2">
            <label className="text-slate-600 dark:text-zinc-400 block mb-1">Popup Release Message</label>
            <input
              type="text"
              value={mobileRelease.releaseNotes}
              onChange={e => setMobileRelease({ ...mobileRelease, releaseNotes: e.target.value })}
              className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveConfig(false)}
            className="px-5 py-2.5 rounded-xl bg-[var(--accent-color)] text-white font-bold text-xs uppercase tracking-wider glow-accent hover:brightness-110 disabled:opacity-50 flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            Save Mobile APK Popup Settings
          </button>
        </div>
      </div>
    </div>
  );
};
