import React, { useState } from 'react';
import { useTrading } from '../context/TradingContext.tsx';
import { 
  Radio, 
  Plus, 
  Trash2, 
  Download, 
  RefreshCw, 
  ExternalLink, 
  CheckCircle2, 
  AlertCircle, 
  XOctagon, 
  Edit3, 
  ShieldCheck, 
  TrendingUp, 
  TrendingDown,
  Layers,
  Clock,
  Zap,
  Server
} from 'lucide-react';
import type { Position, MT5Account } from '../types/index.ts';

export const MetatraderView: React.FC = () => {
  const {
    accounts,
    activeAccount,
    setActiveAccount,
    connectAccount,
    disconnectAccount,
    testAccountConnection,
    deleteAccount,
    setIsAddAccountModalOpen,
    setIsEASetupModalOpen,
    positions,
    closePosition,
    closeAllPositions,
    setPositionToModify,
    refreshAllData,
  } = useTrading();

  const [testingId, setTestingId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [confirmDeleteAccountId, setConfirmDeleteAccountId] = useState<string | null>(null);
  const [confirmCloseAll, setConfirmCloseAll] = useState(false);
  const [confirmCloseTicket, setConfirmCloseTicket] = useState<number | null>(null);

  const handleTest = async (id: string) => {
    setTestingId(id);
    await testAccountConnection(id);
    setTestingId(null);
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refreshAllData();
    setTimeout(() => setIsRefreshing(false), 600);
  };

  const totalFloatingProfit = positions.reduce((sum, p) => sum + p.profit, 0);

  return (
    <div className="pb-28 pt-2 max-w-5xl mx-auto px-4">
      {/* Top Header & Fast Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-white flex items-center gap-2">
            <Server className="w-6 h-6 text-[var(--accent-color)]" />
            MetaTrader 5 Command Core
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Windows Desktop EA and VPS bridge integration with zero artificial simulation.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleRefresh}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-xs font-semibold text-zinc-300 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <button
            onClick={() => setIsEASetupModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-900 hover:border-[var(--accent-color)] border border-white/10 text-xs font-bold text-white transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[var(--accent-color)]" />
            Download MQL5 Bridge
          </button>

          <button
            onClick={() => setIsAddAccountModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--accent-color)] hover:brightness-110 text-white text-xs font-bold glow-accent transition-all"
          >
            <Plus className="w-4 h-4" />
            Add MT5 Account
          </button>
        </div>
      </div>

      {/* Connected Accounts Cards List */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs uppercase font-extrabold tracking-wider text-zinc-400">
            Registered Trading Terminals ({accounts.length})
          </h2>
          <span className="text-[11px] text-zinc-500 font-mono">Any broker supported</span>
        </div>

        {accounts.length === 0 ? (
          <div className="cyber-panel rounded-3xl p-8 text-center space-y-3 border-dashed border-white/15">
            <Server className="w-9 h-9 mx-auto text-[var(--accent-color)] opacity-80" />
            <div>
              <h3 className="text-sm font-black uppercase tracking-wide text-white">No Broker Accounts Connected</h3>
              <p className="text-xs text-zinc-400 max-w-md mx-auto mt-1">
                Register your real Demo or Live MT5 broker login and attach <span className="font-mono text-zinc-200">Spectre_Bridge_EA.mq5</span> on your MT5 Desktop/VPS terminal to stream real balance, equity, and positions.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                onClick={() => setIsAddAccountModalOpen(true)}
                className="px-4 py-2 rounded-xl bg-[var(--accent-color)] text-white text-xs font-bold uppercase glow-accent"
              >
                Add MT5 Broker Login
              </button>
              <button
                onClick={() => setIsEASetupModalOpen(true)}
                className="px-4 py-2 rounded-xl bg-zinc-900 border border-white/10 text-zinc-200 text-xs font-semibold"
              >
                EA Bridge Setup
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
                  isCurrent ? 'border-[var(--accent-color)] glow-accent-subtle ring-1 ring-[var(--accent-color)]/50' : 'hover:border-white/20'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${
                        isVerifiedOnline ? 'bg-emerald-400 animate-pulse' : isMismatch ? 'bg-red-500' : 'bg-zinc-600'
                      }`} />
                      <h3 className="text-sm font-bold text-white tracking-tight">{acc.name}</h3>
                    </div>
                    <span className="text-[11px] text-zinc-400 block mt-0.5">{acc.broker}</span>
                  </div>

                  <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded ${
                    acc.accountType === 'LIVE' ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                  }`}>
                    {acc.accountType}
                  </span>
                </div>

                {/* Broker Verification Badge */}
                <div className="mb-2.5">
                  {isVerifiedOnline ? (
                    <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold uppercase text-emerald-400">
                      <ShieldCheck className="w-3 h-3" /> Verified Broker Data
                    </div>
                  ) : isMismatch ? (
                    <div className="p-2 rounded-lg bg-red-950/40 border border-red-500/40 text-[10px] text-red-300 space-y-0.5">
                      <div className="font-bold uppercase text-red-400 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" /> Broker Details Mismatch
                      </div>
                      <p>{acc.verificationError || 'Registered login, server, or account type did not match live MT5 broker data.'}</p>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-zinc-800 border border-white/10 text-[10px] font-semibold uppercase text-zinc-400">
                      <Clock className="w-3 h-3 text-amber-400" /> Unverified · Attach MT5 EA
                    </div>
                  )}
                </div>

                <div className="space-y-1 font-mono text-xs my-3 text-zinc-300">
                  <div className="flex justify-between">
                    <span className="text-zinc-500 font-sans">Login ID:</span>
                    <span className="text-white font-bold">{acc.login}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500 font-sans">Server:</span>
                    <span className="text-zinc-300 truncate max-w-[140px]">{acc.server}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500 font-sans">Balance:</span>
                    <span className="text-white font-bold">
                      {isVerifiedOnline ? `${acc.currency} ${acc.balance.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : 'Awaiting Verification'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500 font-sans">Equity:</span>
                    <span className="text-emerald-400 font-bold">
                      {isVerifiedOnline ? `${acc.currency} ${acc.equity.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : '—'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500 font-sans">Leverage:</span>
                    <span className="text-zinc-300">{isVerifiedOnline && acc.leverage ? `1:${acc.leverage}` : '—'}</span>
                  </div>
                </div>

                {/* Account Action Buttons */}
                <div className="pt-2.5 border-t border-white/5 flex items-center justify-between gap-1 text-[11px]">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleTest(acc.id);
                    }}
                    disabled={testingId === acc.id}
                    className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-medium disabled:opacity-50"
                  >
                    {testingId === acc.id ? 'Checking...' : 'Check Status'}
                  </button>

                  {isVerifiedOnline ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        disconnectAccount(acc.id);
                      }}
                      className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-red-950 text-zinc-300 hover:text-red-300 font-medium"
                    >
                      Disconnect
                    </button>
                  ) : (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        connectAccount(acc.id);
                      }}
                      className="px-2.5 py-1 rounded bg-emerald-900/60 hover:bg-emerald-800 text-emerald-200 font-medium"
                    >
                      Sync EA
                    </button>
                  )}

                  {confirmDeleteAccountId === acc.id ? (
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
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
                        className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteAccountId(acc.id);
                      }}
                      className="p-1 rounded text-zinc-500 hover:text-red-400 hover:bg-white/5"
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
      <div className="cyber-panel rounded-3xl p-5 shadow-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-black uppercase tracking-tight text-white">
                Live Positions Monitor
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-zinc-800 text-xs font-mono font-bold text-zinc-300">
                {positions.length} Open
              </span>
            </div>
            <p className="text-xs text-zinc-400 mt-0.5">
              Live trades synchronized with desktop MT5 order book.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <span className="text-[10px] text-zinc-500 uppercase block font-semibold">Total Floating P&L</span>
              <span className={`text-base font-mono font-bold tabular-nums ${totalFloatingProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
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
                    className="px-2.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmCloseAll(true)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600/80 hover:bg-red-600 text-white font-bold text-xs uppercase tracking-wider glow-accent transition-all"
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
          <div className="text-center py-12 text-zinc-500">
            <Radio className="w-8 h-8 mx-auto mb-2 opacity-40 animate-pulse text-[var(--accent-color)]" />
            <p className="text-sm font-semibold text-zinc-300">No active positions open</p>
            <p className="text-xs text-zinc-500 mt-1">Trading robots are monitoring the market for valid setups.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead>
                <tr className="border-b border-white/10 text-zinc-400 uppercase font-sans text-[10px] tracking-wider">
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
              <tbody className="divide-y divide-white/5">
                {positions.map(pos => {
                  const isBuy = pos.type === 'BUY';
                  const isProfitable = pos.profit >= 0;

                  return (
                    <tr key={pos.ticket} className="hover:bg-white/5 transition-colors">
                      <td className="py-3 px-2">
                        <span className="font-bold text-white block">#{pos.ticket}</span>
                        <span className="text-[10px] text-zinc-500 font-sans uppercase">
                          {pos.robotId.replace('_', ' ')}
                        </span>
                      </td>

                      <td className="py-3 px-2">
                        <span className="font-bold text-white tracking-wide">{pos.symbol}</span>
                      </td>

                      <td className="py-3 px-2">
                        <span className={`inline-flex items-center gap-1 font-bold ${isBuy ? 'text-emerald-400' : 'text-red-400'}`}>
                          {isBuy ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                          {pos.type}
                        </span>
                        <span className="text-zinc-400 ml-1.5">{pos.lots} Lots</span>
                      </td>

                      <td className="py-3 px-2 text-zinc-300">{pos.openPrice}</td>

                      <td className="py-3 px-2 font-bold text-white">{pos.currentPrice}</td>

                      <td className="py-3 px-2 text-[11px]">
                        <div className="text-zinc-400">SL: <span className="text-red-400">{pos.sl || 'None'}</span></div>
                        <div className="text-zinc-400">TP: <span className="text-emerald-400">{pos.tp || 'None'}</span></div>
                      </td>

                      <td className={`py-3 px-2 text-right font-bold text-sm tabular-nums ${isProfitable ? 'text-emerald-400' : 'text-red-400'}`}>
                        {isProfitable ? '+' : ''}${pos.profit.toFixed(2)}
                        <span className="text-[10px] block font-normal opacity-80">{pos.pips >= 0 ? '+' : ''}{pos.pips} pips</span>
                      </td>

                      <td className="py-3 px-2 text-right font-sans">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setPositionToModify(pos)}
                            className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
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
                                className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              onClick={() => setConfirmCloseTicket(pos.ticket)}
                              className="px-2 py-1 rounded-lg bg-red-950/60 hover:bg-red-900 border border-red-500/30 text-red-300 text-xs font-semibold"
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
    </div>
  );
};
