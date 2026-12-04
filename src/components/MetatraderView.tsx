import React, { useState } from 'react';
import { useTrading } from '../context/TradingContext.tsx';
import { ExecutionDebugConsole } from './ExecutionDebugConsole.tsx';
import {
  Radio,
  Plus,
  Trash2,
  RefreshCw,
  ExternalLink,
  AlertCircle,
  XOctagon,
  Edit3,
  ShieldCheck,
  TrendingUp,
  TrendingDown,
  Clock,
  Cloud,
  Shield,
  Layers,
} from 'lucide-react';

export const MetatraderView: React.FC = () => {
  const {
    accounts,
    activeAccount,
    setActiveAccount,
    connectAccount,
    disconnectAccount,
    testAccountConnection,
    deleteAccount,
    syncProviderAccounts,
    setIsAddAccountModalOpen,
    positions,
    pendingOrders,
    closePosition,
    closeAllPositions,
    cancelPendingOrder,
    setPositionToModify,
    publicConfig,
    setActiveTab,
  } = useTrading();

  const [testingId, setTestingId] = useState<string | null>(null);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [reconnectAccountId, setReconnectAccountId] = useState<string | null>(null);
  const [reconnectPassword, setReconnectPassword] = useState('');
  const [reconnectError, setReconnectError] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [confirmDeleteAccountId, setConfirmDeleteAccountId] = useState<string | null>(null);
  const [confirmCloseAll, setConfirmCloseAll] = useState(false);
  const [confirmCloseTicket, setConfirmCloseTicket] = useState<number | null>(null);
  const [cancellingOrderTicket, setCancellingOrderTicket] = useState<number | null>(null);

  const handleTest = async (id: string) => {
    setTestingId(id);
    await testAccountConnection(id);
    setTestingId(null);
  };

  const handleReconnectClick = async (id: string) => {
    setConnectingId(id);
    setReconnectError(null);
    const res = await connectAccount(id);
    setConnectingId(null);
    if (!res.ok && res.requiresPassword) {
      setReconnectAccountId(id);
      setReconnectPassword('');
      setReconnectError(res.error || 'Enter your MT4/MT5 trading password to re-establish the TickerAll session.');
    }
  };

  const handleReconnectWithPassword = async (id: string) => {
    if (!reconnectPassword) {
      setReconnectError('Enter your MT4/MT5 trading password.');
      return;
    }
    setConnectingId(id);
    setReconnectError(null);
    const pwd = reconnectPassword;
    setReconnectPassword('');
    const res = await connectAccount(id, pwd);
    setConnectingId(null);
    if (res.ok) {
      setReconnectAccountId(null);
      setReconnectError(null);
    } else {
      setReconnectError(res.error || 'Failed to reconnect session.');
    }
  };

  const handleCloudSync = async () => {
    setIsSyncing(true);
    await syncProviderAccounts();
    setIsSyncing(false);
  };

  const totalFloatingProfit = positions.reduce((sum, p) => sum + p.profit, 0);

  return (
    <div className="pb-28 pt-2 max-w-5xl mx-auto px-4">
      {/* Top Header & Cloud API Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-[#0F172A] dark:text-white flex items-center gap-2">
            <Cloud className="w-6 h-6 text-[var(--accent-color)]" />
            Cloud Broker Accounts
          </h1>
          <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
            Direct HTTPS integration via <strong className="text-[#0F172A] dark:text-zinc-200">{publicConfig.providerLabel}</strong> — zero PC bridge required.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleCloudSync}
            disabled={isSyncing}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 border border-[#E2E8F0] dark:border-white/10 text-xs font-bold text-emerald-700 dark:text-emerald-300 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'Syncing...' : 'Sync Cloud Accounts'}
          </button>

          <a
            href={publicConfig.dashboardUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:border-[var(--accent-color)] border border-[#E2E8F0] dark:border-white/10 text-xs font-bold text-[#0F172A] dark:text-white transition-colors"
          >
            Open Provider Dashboard
            <ExternalLink className="w-3.5 h-3.5 text-[var(--accent-color)]" />
          </a>

          <button
            onClick={() => setActiveTab('admin')}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:border-[var(--accent-color)] border border-[#E2E8F0] dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-300"
          >
            <Shield className="w-3.5 h-3.5 text-[var(--accent-color)]" />
            API Settings
          </button>

          <button
            onClick={() => setIsAddAccountModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--accent-color)] hover:brightness-110 text-white text-xs font-bold glow-accent transition-all"
          >
            <Plus className="w-4 h-4" />
            Connect Account
          </button>
        </div>
      </div>

      {/* Active Cloud Provider Banner */}
      <div className="mb-5 p-3.5 rounded-2xl bg-white dark:bg-[#0e1017]/90 border border-[#E2E8F0] dark:border-white/10 shadow-sm dark:shadow-none flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className={`w-2.5 h-2.5 rounded-full ${publicConfig.hasApiKey ? 'bg-emerald-500 dark:bg-emerald-400' : 'bg-amber-500 dark:bg-amber-400'}`} />
          <span className="font-bold text-[#0F172A] dark:text-white uppercase">{publicConfig.providerLabel}</span>
          <span className="text-slate-500 dark:text-zinc-500 font-mono text-[11px]">{publicConfig.dashboardUrl}</span>
          {publicConfig.demoOnlyTesting && (
            <span className="px-2 py-0.5 rounded bg-amber-500/15 dark:bg-amber-500/20 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[10px] font-bold uppercase">
              Demo Testing Filter ON
            </span>
          )}
        </div>
        <span className="text-[11px] text-slate-500 dark:text-zinc-400">
          {publicConfig.hasApiKey ? 'API Key Active' : 'Add API Key in Admin Console'}
        </span>
      </div>

      {/* Connected Accounts Cards List */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs uppercase font-extrabold tracking-wider text-slate-500 dark:text-zinc-400">
            Connected Cloud Trading Accounts ({accounts.length})
          </h2>
          <span className="text-[11px] text-slate-500 dark:text-zinc-500 font-mono">
            TickerAll Cloud API · MT4 / MT5 · MOBILE
          </span>
        </div>

        {accounts.length === 0 ? (
          <div className="cyber-panel rounded-3xl p-8 text-center space-y-3 border-dashed border-slate-300 dark:border-white/15">
            <Cloud className="w-9 h-9 mx-auto text-[var(--accent-color)] opacity-80" />
            <div>
              <h3 className="text-sm font-black uppercase tracking-wide text-[#0F172A] dark:text-white">No Cloud Broker Accounts Synced</h3>
              <p className="text-xs text-slate-600 dark:text-zinc-400 max-w-lg mx-auto mt-1">
                Configure your <strong className="text-[#0F172A] dark:text-zinc-200">{publicConfig.providerLabel}</strong> API key in the Admin Console (defaulting to{' '}
                <span className="font-mono text-slate-800 dark:text-zinc-200">tickerall.com/dashboard/accounts</span>) and click <strong className="text-[#0F172A] dark:text-white">Sync Cloud Accounts</strong> to fetch your real demo or live accounts directly over HTTPS.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2 flex-wrap">
              <button
                onClick={handleCloudSync}
                disabled={isSyncing}
                className="px-4 py-2 rounded-xl bg-[var(--accent-color)] text-white text-xs font-bold uppercase glow-accent"
              >
                {isSyncing ? 'Syncing...' : `Sync from ${publicConfig.providerLabel}`}
              </button>
              <button
                onClick={() => setIsAddAccountModalOpen(true)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 text-slate-700 dark:text-zinc-200 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-zinc-800"
              >
                Link Account Manually
              </button>
              <button
                onClick={() => setActiveTab('admin')}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 hover:border-[var(--accent-color)] text-slate-700 dark:text-zinc-200 text-xs font-semibold"
              >
                Open Admin API Console
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {accounts.map(acc => {
              const isCurrent = activeAccount?.id === acc.id;
              const isVerifiedOnline = Boolean(acc.terminalOnline && acc.status === 'connected' && acc.brokerVerified);
              const isMismatch = acc.verificationStatus === 'mismatch';

              return (
                <div
                  key={acc.id}
                  onClick={() => setActiveAccount(acc)}
                  className={`cyber-panel rounded-2xl p-4 cursor-pointer transition-all relative ${
                    isCurrent
                      ? 'border-[var(--accent-color)] glow-accent-subtle ring-1 ring-[var(--accent-color)]/50'
                      : 'hover:border-slate-300 dark:hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            isVerifiedOnline ? 'bg-emerald-500 dark:bg-emerald-400 animate-pulse' : isMismatch ? 'bg-red-500' : 'bg-slate-400 dark:bg-zinc-600'
                          }`}
                        />
                        <h3 className="text-sm font-bold text-[#0F172A] dark:text-white tracking-tight">{acc.name}</h3>
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400 block mt-0.5">{acc.broker}</span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-[#E2E8F0] dark:border-white/10">
                        {(acc.platform || 'mt5').toUpperCase()}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded ${
                          acc.accountType === 'LIVE'
                            ? 'bg-red-500/15 dark:bg-red-500/20 text-red-700 dark:text-red-400 border border-red-500/30'
                            : 'bg-amber-500/15 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                        }`}
                      >
                        {acc.accountType}
                      </span>
                    </div>
                  </div>

                  {/* Cloud Verification Badge */}
                  <div className="mb-2.5 space-y-1.5">
                    {isVerifiedOnline ? (
                      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">
                        <ShieldCheck className="w-3 h-3" /> Online · {acc.rawStatus || 'connected'}
                      </div>
                    ) : isMismatch ? (
                      <div className="p-2 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/40 text-[10px] text-red-800 dark:text-red-300 space-y-0.5">
                        <div className="font-bold uppercase text-red-600 dark:text-red-400 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" /> Connection Error
                        </div>
                        <p className="break-words">{acc.verificationError || 'TickerAll verification failed for this account.'}</p>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 border border-[#E2E8F0] dark:border-white/10 text-[10px] font-semibold uppercase text-slate-600 dark:text-zinc-400">
                          <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400" /> {(acc.rawStatus || acc.status || 'offline').toUpperCase()}
                        </div>
                        {acc.verificationError && (
                          <p className="text-[10px] text-amber-700 dark:text-amber-300 leading-snug break-words">
                            {acc.verificationError}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1 font-mono text-xs my-3 text-slate-700 dark:text-zinc-300">
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-zinc-500 font-sans">Login ID:</span>
                      <span className="text-[#0F172A] dark:text-white font-bold">{acc.login}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-zinc-500 font-sans">Server:</span>
                      <span className="text-slate-700 dark:text-zinc-300 truncate max-w-[155px]" title={acc.server}>{acc.server}</span>
                    </div>
                    {acc.externalAccountId && (
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-zinc-500 font-sans">Account ID:</span>
                        <span className="text-slate-500 dark:text-zinc-400 truncate max-w-[130px] text-[10px]" title={acc.externalAccountId}>
                          {acc.externalAccountId}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-zinc-500 font-sans">Balance:</span>
                      <span className="text-[#0F172A] dark:text-white font-bold">
                        {isVerifiedOnline ? `${acc.currency} ${acc.balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-zinc-500 font-sans">Equity:</span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                        {isVerifiedOnline ? `${acc.currency} ${acc.equity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-zinc-500 font-sans">Margin / Free:</span>
                      <span className="text-slate-700 dark:text-zinc-300 text-[11px]">
                        {isVerifiedOnline
                          ? `${acc.margin.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / ${acc.freeMargin.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                          : '—'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-zinc-500 font-sans">Leverage:</span>
                      <span className="text-slate-700 dark:text-zinc-300">{isVerifiedOnline && acc.leverage ? `1:${acc.leverage}` : '—'}</span>
                    </div>
                  </div>

                  {/* Inline Password Reconnect Form for Cooled/Offline Sessions */}
                  {reconnectAccountId === acc.id && !isVerifiedOnline && (
                    <div
                      onClick={e => e.stopPropagation()}
                      className="mb-3 p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 space-y-2 text-[11px]"
                    >
                      {reconnectError && (
                        <p className="text-red-600 dark:text-red-300 text-[10px] leading-snug break-words">{reconnectError}</p>
                      )}
                      <input
                        type="password"
                        value={reconnectPassword}
                        onChange={e => setReconnectPassword(e.target.value)}
                        placeholder={`Enter ${(acc.platform || 'mt5').toUpperCase()} password to reconnect`}
                        className="w-full bg-white dark:bg-black/60 border border-[#E2E8F0] dark:border-white/10 rounded-lg px-2.5 py-1.5 text-[#0F172A] dark:text-white font-mono text-xs outline-none focus:border-[var(--accent-color)]"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setReconnectAccountId(null);
                            setReconnectPassword('');
                            setReconnectError(null);
                          }}
                          className="px-2 py-1 rounded bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={connectingId === acc.id}
                          onClick={() => handleReconnectWithPassword(acc.id)}
                          className="px-2.5 py-1 rounded bg-[var(--accent-color)] text-white font-bold disabled:opacity-50"
                        >
                          {connectingId === acc.id ? 'Connecting...' : 'Reconnect Session'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Account Action Buttons */}
                  <div className="pt-2.5 border-t border-[#E2E8F0] dark:border-white/5 flex items-center justify-between gap-1 text-[11px]">
                    <button
                      onClick={e => {
                        e.stopPropagation();
                        handleTest(acc.id);
                      }}
                      disabled={testingId === acc.id}
                      className="px-2.5 py-1 rounded bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 font-medium disabled:opacity-50"
                    >
                      {testingId === acc.id ? 'Checking...' : 'Check Status'}
                    </button>

                    {isVerifiedOnline ? (
                      <button
                        onClick={e => {
                          e.stopPropagation();
                          disconnectAccount(acc.id);
                        }}
                        className="px-2.5 py-1 rounded bg-slate-100 dark:bg-zinc-800 hover:bg-red-50 dark:hover:bg-red-950 text-slate-700 dark:text-zinc-300 hover:text-red-600 dark:hover:text-red-300 font-medium"
                      >
                        Disconnect
                      </button>
                    ) : (
                      <button
                        onClick={e => {
                          e.stopPropagation();
                          handleReconnectClick(acc.id);
                        }}
                        disabled={connectingId === acc.id}
                        className="px-2.5 py-1 rounded bg-emerald-600 dark:bg-emerald-900/60 hover:bg-emerald-500 dark:hover:bg-emerald-800 text-white dark:text-emerald-200 font-medium disabled:opacity-50"
                      >
                        {connectingId === acc.id ? 'Syncing...' : 'Reconnect'}
                      </button>
                    )}

                    {confirmDeleteAccountId === acc.id ? (
                      <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                        <button
                          onClick={() => {
                            deleteAccount(acc.id);
                            setConfirmDeleteAccountId(null);
                          }}
                          className="px-2 py-1 rounded bg-red-600 hover:bg-red-500 text-white font-bold"
                        >
                          Confirm
                        </button>
                        <button
                          onClick={() => setConfirmDeleteAccountId(null)}
                          className="px-2 py-1 rounded bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={e => {
                          e.stopPropagation();
                          setConfirmDeleteAccountId(acc.id);
                        }}
                        className="p-1 rounded text-slate-500 dark:text-zinc-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-white/5"
                        title="Delete Account"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Live Positions & Trade Execution Desk */}
      <div className="cyber-panel rounded-3xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0] dark:border-white/10 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-black uppercase tracking-tight text-[#0F172A] dark:text-white">
                Live Positions Monitor
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-zinc-800 text-xs font-mono font-bold text-slate-700 dark:text-zinc-300">
                {positions.length} Open
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
              Live trades fetched directly from {publicConfig.providerLabel}.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <span className="text-[10px] text-slate-500 dark:text-zinc-500 uppercase block font-semibold">Total Floating P&amp;L</span>
              <span className={`text-base font-mono font-bold tabular-nums ${totalFloatingProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                {totalFloatingProfit >= 0 ? '+' : ''}${totalFloatingProfit.toFixed(2)} USD
              </span>
            </div>

            {positions.length > 0 && (
              confirmCloseAll ? (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => {
                      closeAllPositions();
                      setConfirmCloseAll(false);
                    }}
                    className="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs uppercase tracking-wider glow-accent transition-all"
                  >
                    Confirm Close All
                  </button>
                  <button
                    onClick={() => setConfirmCloseAll(false)}
                    className="px-2.5 py-2 rounded-xl bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmCloseAll(true)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs uppercase tracking-wider glow-accent transition-all"
                >
                  <XOctagon className="w-4 h-4" />
                  Close All
                </button>
              )
            )}
          </div>
        </div>

        {/* Positions Table */}
        {positions.length === 0 ? (
          <div className="text-center py-12 text-slate-500 dark:text-zinc-500">
            <Radio className="w-8 h-8 mx-auto mb-2 opacity-50 animate-pulse text-[var(--accent-color)]" />
            <p className="text-sm font-semibold text-slate-700 dark:text-zinc-300">No active positions open</p>
            <p className="text-xs text-slate-500 dark:text-zinc-500 mt-1">
              Open positions reported by {publicConfig.providerLabel} appear here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] dark:border-white/10 text-slate-500 dark:text-zinc-400 uppercase font-sans text-[10px] tracking-wider">
                  <th className="py-2.5 px-2">Ticket / Robot</th>
                  <th className="py-2.5 px-2">Symbol</th>
                  <th className="py-2.5 px-2">Type / Lots</th>
                  <th className="py-2.5 px-2">Open Price</th>
                  <th className="py-2.5 px-2">Current</th>
                  <th className="py-2.5 px-2">SL / TP</th>
                  <th className="py-2.5 px-2 text-right">Profit (USD)</th>
                  <th className="py-2.5 px-2 text-right font-sans">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-white/5">
                {positions.map(pos => {
                  const isBuy = pos.type === 'BUY';
                  const isProfitable = pos.profit >= 0;

                  return (
                    <tr key={pos.ticket} className="hover:bg-slate-50 dark:hover:bg-white/5 transition-colors">
                      <td className="py-3 px-2">
                        <span className="font-bold text-[#0F172A] dark:text-white block">#{pos.ticket}</span>
                        <span className="text-[10px] text-slate-500 dark:text-zinc-500 font-sans uppercase">
                          {pos.robotId.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-2">
                        <span className="font-bold text-[#0F172A] dark:text-white tracking-wide">{pos.symbol}</span>
                      </td>
                      <td className="py-3 px-2">
                        <span className={`inline-flex items-center gap-1 font-bold ${isBuy ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                          {isBuy ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                          {pos.type}
                        </span>
                        <span className="text-slate-600 dark:text-zinc-400 ml-1.5">{pos.lots} Lots</span>
                      </td>
                      <td className="py-3 px-2 text-slate-700 dark:text-zinc-300">{pos.openPrice}</td>
                      <td className="py-3 px-2 font-bold text-[#0F172A] dark:text-white">{pos.currentPrice}</td>
                      <td className="py-3 px-2 text-[11px]">
                        <div className="text-slate-500 dark:text-zinc-400">SL: <span className="text-red-600 dark:text-red-400">{pos.sl || 'None'}</span></div>
                        <div className="text-slate-500 dark:text-zinc-400">TP: <span className="text-emerald-600 dark:text-emerald-400">{pos.tp || 'None'}</span></div>
                      </td>
                      <td className={`py-3 px-2 text-right font-bold text-sm tabular-nums ${isProfitable ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                        {isProfitable ? '+' : ''}${pos.profit.toFixed(2)}
                        <span className="text-[10px] block font-normal opacity-80">{pos.pips >= 0 ? '+' : ''}{pos.pips} pips</span>
                      </td>
                      <td className="py-3 px-2 text-right font-sans">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setPositionToModify(pos)}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300"
                            title="Modify SL/TP"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {confirmCloseTicket === pos.ticket ? (
                            <>
                              <button
                                onClick={() => {
                                  closePosition(pos.ticket);
                                  setConfirmCloseTicket(null);
                                }}
                                className="px-2 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold"
                              >
                                Confirm
                              </button>
                              <button
                                onClick={() => setConfirmCloseTicket(null)}
                                className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 text-xs"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              onClick={() => setConfirmCloseTicket(pos.ticket)}
                              className="px-2 py-1 rounded-lg bg-red-50 dark:bg-red-950/60 hover:bg-red-100 dark:hover:bg-red-900 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 text-xs font-semibold"
                            >
                              Close
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pending Limit & Stop Orders Monitor */}
      <div className="cyber-panel rounded-3xl p-5 mt-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E2E8F0] dark:border-white/10 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-[var(--accent-color)]" />
              <h2 className="text-lg font-black uppercase tracking-tight text-[#0F172A] dark:text-white">
                Pending Limit &amp; Stop Orders
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-zinc-800 text-xs font-mono font-bold text-slate-700 dark:text-zinc-300">
                {pendingOrders.length} Active
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
              Resting BUY_LIMIT, SELL_LIMIT, BUY_STOP, and SELL_STOP orders placed by SPECTRE STRADDLE, CRT, or manual tests.
            </p>
          </div>
        </div>

        {pendingOrders.length === 0 ? (
          <div className="text-center py-8 text-slate-500 dark:text-zinc-500">
            <Layers className="w-7 h-7 mx-auto mb-2 opacity-40 text-[var(--accent-color)]" />
            <p className="text-sm font-semibold text-slate-700 dark:text-zinc-300">No pending limit or stop orders</p>
            <p className="text-xs text-slate-500 dark:text-zinc-500 mt-1">
              Pending orders placed by EAs or the Test Limit Order diagnostic button appear here immediately.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] dark:border-white/10 text-slate-500 dark:text-zinc-400 uppercase font-sans text-[10px] tracking-wider">
                  <th className="py-2.5 px-2">Order / Source</th>
                  <th className="py-2.5 px-2">Symbol</th>
                  <th className="py-2.5 px-2">Order Type / Lots</th>
                  <th className="py-2.5 px-2">Trigger Price</th>
                  <th className="py-2.5 px-2">Current</th>
                  <th className="py-2.5 px-2">SL / TP</th>
                  <th className="py-2.5 px-2 text-right font-sans">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-white/5">
                {pendingOrders.map(ord => {
                  const isBuy = ord.type.startsWith('BUY');
                  return (
                    <tr key={ord.ticket} className="hover:bg-slate-50 dark:hover:bg-white/5 transition-colors">
                      <td className="py-3 px-2">
                        <span className="font-bold text-[#0F172A] dark:text-white block">#{ord.ticket}</span>
                        <span className="text-[10px] text-slate-500 dark:text-zinc-500 font-sans uppercase">
                          {String(ord.robotId).replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-2 font-bold text-[#0F172A] dark:text-white">{ord.symbol}</td>
                      <td className="py-3 px-2">
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                            isBuy
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                              : 'bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30'
                          }`}
                        >
                          {ord.type}
                        </span>
                        <span className="text-slate-600 dark:text-zinc-400 ml-2">{ord.lots} Lots</span>
                      </td>
                      <td className="py-3 px-2 font-bold text-cyan-700 dark:text-cyan-400">{ord.price}</td>
                      <td className="py-3 px-2 text-slate-700 dark:text-zinc-300">
                        {ord.currentPrice !== undefined ? ord.currentPrice : '—'}
                      </td>
                      <td className="py-3 px-2 text-[11px]">
                        <div className="text-slate-500 dark:text-zinc-400">SL: <span className="text-red-600 dark:text-red-400">{ord.sl || 'None'}</span></div>
                        <div className="text-slate-500 dark:text-zinc-400">TP: <span className="text-emerald-600 dark:text-emerald-400">{ord.tp || 'None'}</span></div>
                      </td>
                      <td className="py-3 px-2 text-right font-sans">
                        <button
                          type="button"
                          disabled={cancellingOrderTicket === ord.ticket}
                          onClick={async () => {
                            setCancellingOrderTicket(ord.ticket);
                            await cancelPendingOrder(ord.ticket);
                            setCancellingOrderTicket(null);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/60 hover:bg-red-100 dark:hover:bg-red-900 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 text-xs font-semibold disabled:opacity-50"
                        >
                          {cancellingOrderTicket === ord.ticket ? 'Cancelling...' : 'Cancel'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Live Execution Debug Console & 1-Click Test Order Panel */}
      <div className="mt-6">
        <ExecutionDebugConsole defaultExpanded />
      </div>
    </div>
  );
};
