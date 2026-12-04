import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext.tsx';
import { X, Cloud, ShieldCheck, ExternalLink } from 'lucide-react';
import type { AccountType } from '../../types/index.ts';

export const AddAccountModal: React.FC = () => {
  const { isAddAccountModalOpen, setIsAddAccountModalOpen, addAccount, showToast, publicConfig, setActiveTab } = useTrading();

  const [mode, setMode] = useState<'credentials' | 'account_id'>('credentials');
  const [externalAccountId, setExternalAccountId] = useState('');
  const [name, setName] = useState('');
  const [broker, setBroker] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [server, setServer] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('DEMO');
  const [currency, setCurrency] = useState('USD');
  const [leverage, setLeverage] = useState('500');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isAddAccountModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'account_id') {
      if (!externalAccountId.trim()) {
        showToast(`Enter your ${publicConfig.providerLabel} Account ID`);
        return;
      }
    } else if (!name.trim() || !broker.trim() || !login.trim() || !password.trim() || !server.trim()) {
      showToast('Please enter all broker details including login ID, password, and server name');
      return;
    }

    setIsSubmitting(true);
    const success = await addAccount(
      mode === 'account_id'
        ? {
            externalAccountId: externalAccountId.trim(),
            name: name.trim() || undefined,
            accountType,
          }
        : {
            name: name.trim(),
            broker: broker.trim(),
            login: login.trim(),
            password,
            server: server.trim(),
            accountType,
            currency,
            leverage: parseInt(leverage) || 500,
          }
    );
    setIsSubmitting(false);

    if (success) {
      setIsAddAccountModalOpen(false);
      setExternalAccountId('');
      setName('');
      setBroker('');
      setLogin('');
      setPassword('');
      setServer('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-md">
      <div className="cyber-panel rounded-3xl w-full max-w-md p-5 max-h-[90vh] flex flex-col shadow-2xl border-[#E2E8F0] dark:border-white/20">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0] dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <Cloud className="w-5 h-5 text-[var(--accent-color)]" />
            <div>
              <h2 className="text-base font-black uppercase tracking-tight text-[#0F172A] dark:text-white">
                Connect Cloud MT5 Account
              </h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400">
                Direct API connection via {publicConfig.providerLabel}
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsAddAccountModalOpen(false)}
            className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switch */}
        <div className="mt-3 grid grid-cols-2 gap-1.5 bg-slate-100 dark:bg-zinc-900 p-1 rounded-xl border border-[#E2E8F0] dark:border-white/10 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setMode('credentials')}
            className={`py-1.5 rounded-lg transition-all ${
              mode === 'credentials' ? 'bg-[var(--accent-color)] text-white' : 'text-slate-600 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white'
            }`}
          >
            Broker Login Details
          </button>
          <button
            type="button"
            onClick={() => setMode('account_id')}
            className={`py-1.5 rounded-lg transition-all ${
              mode === 'account_id' ? 'bg-[var(--accent-color)] text-white' : 'text-slate-600 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white'
            }`}
          >
            Cloud Account ID
          </button>
        </div>

        {!publicConfig.hasApiKey && (
          <div className="mt-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
            <span>Set your {publicConfig.providerLabel} API key in Admin Console first.</span>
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
        <form onSubmit={handleSubmit} className="mt-3.5 flex-1 overflow-y-auto space-y-3.5 pr-1 text-xs">
          {mode === 'account_id' ? (
            <>
              <div>
                <label className="text-slate-600 dark:text-zinc-400 block mb-1">
                  {publicConfig.providerLabel} Account ID
                </label>
                <input
                  type="text"
                  required
                  placeholder="Paste accountId from tickerall.com/dashboard/accounts"
                  value={externalAccountId}
                  onChange={e => setExternalAccountId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              <div>
                <label className="text-slate-600 dark:text-zinc-400 block mb-1">Friendly Label (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. TickerAll Demo #1"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              <a
                href={publicConfig.dashboardUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[11px] text-[var(--accent-color)] font-bold hover:underline"
              >
                Open {publicConfig.providerLabel} Dashboard <ExternalLink className="w-3 h-3" />
              </a>
            </>
          ) : (
            <>
              <div>
                <label className="text-slate-600 dark:text-zinc-400 block mb-1">Friendly Account Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Exness Demo Test #1"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-600 dark:text-zinc-400 block mb-1">Broker Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Exness, Deriv, ICMarkets"
                    value={broker}
                    onChange={e => setBroker(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
                <div>
                  <label className="text-slate-600 dark:text-zinc-400 block mb-1">Account Type</label>
                  <select
                    value={accountType}
                    onChange={e => setAccountType(e.target.value as AccountType)}
                    className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white outline-none font-bold"
                  >
                    <option value="DEMO">DEMO ACCOUNT</option>
                    <option value="LIVE" disabled={publicConfig.demoOnlyTesting}>
                      LIVE ACCOUNT{publicConfig.demoOnlyTesting ? ' (Admin Demo-Only)' : ''}
                    </option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-600 dark:text-zinc-400 block mb-1">MT5 Login ID</label>
                  <input
                    type="number"
                    required
                    placeholder="e.g. 12345678"
                    value={login}
                    onChange={e => setLogin(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
                <div>
                  <label className="text-slate-600 dark:text-zinc-400 block mb-1">Trading Password</label>
                  <input
                    type="password"
                    required
                    placeholder="••••••••••••"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-600 dark:text-zinc-400 block mb-1">MT5 Server Name (Must match broker exactly)</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Exness-MT5Trial or Deriv-Demo"
                  value={server}
                  onChange={e => setServer(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-600 dark:text-zinc-400 block mb-1">Currency</label>
                  <select
                    value={currency}
                    onChange={e => setCurrency(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white outline-none"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                    <option value="ZAR">ZAR (R)</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-600 dark:text-zinc-400 block mb-1">Leverage</label>
                  <select
                    value={leverage}
                    onChange={e => setLeverage(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white outline-none font-mono"
                  >
                    <option value="100">1:100</option>
                    <option value="200">1:200</option>
                    <option value="500">1:500 (Standard)</option>
                    <option value="1000">1:1000</option>
                    <option value="2000">1:2000</option>
                  </select>
                </div>
              </div>
            </>
          )}

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-900/60 border border-[#E2E8F0] dark:border-white/5 text-[11px] text-slate-600 dark:text-zinc-400 space-y-1">
            <div className="flex items-center gap-1.5 text-slate-800 dark:text-zinc-300 font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Direct Cloud API Session
            </div>
            <p>
              Account credentials are verified directly through your server-configured {publicConfig.providerLabel} endpoint over HTTPS — no PC software needed.
            </p>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsAddAccountModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-300 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2 rounded-xl bg-[var(--accent-color)] text-white font-bold text-xs uppercase glow-accent hover:brightness-110 disabled:opacity-50"
            >
              {isSubmitting ? 'Verifying via API...' : 'Connect Account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
