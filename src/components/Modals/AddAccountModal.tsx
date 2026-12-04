import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext.tsx';
import { X, Cloud, ShieldCheck, AlertCircle, Eye, EyeOff } from 'lucide-react';
import type { MTPlatform } from '../../types/index.ts';

export const AddAccountModal: React.FC = () => {
  const { isAddAccountModalOpen, setIsAddAccountModalOpen, addAccount, publicConfig, setActiveTab } = useTrading();

  const [platform, setPlatform] = useState<MTPlatform>('mt5');
  const [broker, setBroker] = useState('');
  const [server, setServer] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<{ message: string; status?: number; code?: string } | null>(null);

  if (!isAddAccountModalOpen) return null;

  const resetForm = () => {
    setBroker('');
    setServer('');
    setLogin('');
    setPassword('');
    setShowPassword(false);
    setFormError(null);
  };

  const handleClose = () => {
    setFormError(null);
    setIsAddAccountModalOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedServer = server.trim();
    const trimmedLogin = login.trim();

    if (!trimmedServer) {
      setFormError({
        message: 'Enter the exact broker server name from your MT4/MT5 terminal (e.g. Deriv-Demo, Exness-MT5Trial).',
        code: 'MISSING_SERVER',
      });
      return;
    }

    if (!trimmedLogin) {
      setFormError({
        message: 'Enter your numeric MT4/MT5 login number.',
        code: 'MISSING_LOGIN',
      });
      return;
    }

    if (!/^\d{3,15}$/.test(trimmedLogin)) {
      setFormError({
        message: 'MT4/MT5 login must be your numeric trading account number only (do not enter a Cloud Account ID or TickerAll API key).',
        code: 'INVALID_LOGIN_FORMAT',
      });
      return;
    }

    if (!password) {
      setFormError({
        message: 'Enter your MT4/MT5 trading password.',
        code: 'MISSING_PASSWORD',
      });
      return;
    }

    setIsSubmitting(true);
    const result = await addAccount({
      platform,
      broker: broker.trim() || undefined,
      server: trimmedServer,
      login: trimmedLogin,
      password,
    });
    setIsSubmitting(false);

    if (result.ok) {
      resetForm();
      setIsAddAccountModalOpen(false);
    } else {
      setFormError({
        message: result.error || 'Failed to connect MT4/MT5 account via TickerAll Cloud API.',
        status: result.status,
        code: result.errorCode,
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-md">
      <div className="cyber-panel rounded-3xl w-full max-w-md p-5 max-h-[92vh] flex flex-col shadow-2xl border-[#E2E8F0] dark:border-white/20">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0] dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <Cloud className="w-5 h-5 text-[var(--accent-color)]" />
            <div>
              <h2 className="text-base font-black uppercase tracking-tight text-[#0F172A] dark:text-white">
                Connect MT4 / MT5 Account
              </h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400">
                TickerAll Cloud API · MOBILE terminal session
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!publicConfig.hasApiKey && (
          <div className="mt-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
            <span>
              Backend <code className="font-mono font-bold">TICKERALL_API_KEY</code> is not configured yet. Set it in Secrets or Admin Console first.
            </span>
            <button
              type="button"
              onClick={() => {
                setIsAddAccountModalOpen(false);
                setActiveTab('admin');
              }}
              className="px-2.5 py-1 rounded-lg bg-amber-500 text-black font-bold shrink-0"
            >
              Admin
            </button>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} noValidate className="mt-3.5 flex-1 overflow-y-auto space-y-3.5 pr-1 text-xs">
          {/* Platform Selection (MT5 / MT4) & Optional Broker Label */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-slate-600 dark:text-zinc-400 block mb-1 font-semibold">
                Platform *
              </label>
              <div className="grid grid-cols-2 gap-1.5 bg-slate-100 dark:bg-zinc-900 p-1 rounded-xl border border-[#E2E8F0] dark:border-white/10 font-bold">
                <button
                  type="button"
                  onClick={() => setPlatform('mt5')}
                  className={`py-1.5 rounded-lg transition-all uppercase ${
                    platform === 'mt5'
                      ? 'bg-[var(--accent-color)] text-white shadow-sm'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  MT5
                </button>
                <button
                  type="button"
                  onClick={() => setPlatform('mt4')}
                  className={`py-1.5 rounded-lg transition-all uppercase ${
                    platform === 'mt4'
                      ? 'bg-[var(--accent-color)] text-white shadow-sm'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  MT4
                </button>
              </div>
            </div>

            <div>
              <label className="text-slate-600 dark:text-zinc-400 block mb-1 font-semibold">
                Broker Label (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Deriv, Exness, ICMarkets"
                value={broker}
                onChange={e => setBroker(e.target.value)}
                className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white outline-none focus:border-[var(--accent-color)]"
              />
            </div>
          </div>

          {/* Exact MT5/MT4 Server Name */}
          <div>
            <label className="text-slate-600 dark:text-zinc-400 block mb-1 font-semibold">
              Exact {platform.toUpperCase()} Server Name *
            </label>
            <input
              type="text"
              required
              autoComplete="off"
              placeholder="e.g. Deriv-Demo, Exness-MT5Trial, ICMarketsSC-Demo"
              value={server}
              onChange={e => {
                setServer(e.target.value);
                if (formError) setFormError(null);
              }}
              className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
            />
            <p className="text-[10px] text-slate-500 dark:text-zinc-500 mt-1">
              Must match the exact server name shown in your broker email or {platform.toUpperCase()} app.
            </p>
          </div>

          {/* MT5 Login Number & Trading Password */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-slate-600 dark:text-zinc-400 block mb-1 font-semibold">
                {platform.toUpperCase()} Login Number *
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                autoComplete="username"
                placeholder="e.g. 12345678"
                value={login}
                onChange={e => {
                  setLogin(e.target.value);
                  if (formError) setFormError(null);
                }}
                className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
              />
            </div>

            <div>
              <label className="text-slate-600 dark:text-zinc-400 block mb-1 font-semibold">
                {platform.toUpperCase()} Trading Password *
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder="••••••••••••"
                  value={password}
                  onChange={e => {
                    setPassword(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl pl-3 pr-9 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* Exact API / Validation Error Banner */}
          {formError && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 text-red-800 dark:text-red-200 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-[11px] uppercase text-red-700 dark:text-red-300">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Connection Error
                  {formError.status ? ` · HTTP ${formError.status}` : ''}
                  {formError.code ? ` · ${formError.code}` : ''}
                </span>
              </div>
              <p className="text-[11px] leading-relaxed break-words">{formError.message}</p>
            </div>
          )}

          {/* Info Box */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-900/60 border border-[#E2E8F0] dark:border-white/5 text-[11px] text-slate-600 dark:text-zinc-400 space-y-1">
            <div className="flex items-center gap-1.5 text-slate-800 dark:text-zinc-300 font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Verified Backend Session (MOBILE Terminal)
            </div>
            <p>
              Credentials are sent only through the backend to TickerAll (<code className="font-mono">POST /v1/sessions</code>). Demo/Live status, balance, equity, margin, and positions are loaded directly from your broker—never simulated.
            </p>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-300 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2 rounded-xl bg-[var(--accent-color)] text-white font-bold text-xs uppercase glow-accent hover:brightness-110 disabled:opacity-50"
            >
              {isSubmitting ? 'Connecting...' : 'Connect Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
