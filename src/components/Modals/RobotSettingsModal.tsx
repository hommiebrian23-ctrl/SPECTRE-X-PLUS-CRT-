import React, { useState, useEffect, useRef } from 'react';
import { useTrading } from '../../context/TradingContext.tsx';
import { LotSizeControl } from '../LotSizeControl.tsx';
import { X, Shield, Zap, Target, FlaskConical } from 'lucide-react';
import type { RobotSettings } from '../../types/index.ts';

export const RobotSettingsModal: React.FC = () => {
  const {
    isRobotSettingsModalOpen,
    setIsRobotSettingsModalOpen,
    editingRobotId,
    robots,
    updateRobotSettings,
    openRobotBacktest,
  } = useTrading();

  const targetRobot = robots.find(r => r.id === editingRobotId) || robots[0];
  const [form, setForm] = useState<RobotSettings>(targetRobot?.settings);
  const lastLoadedKeyRef = useRef<string>('');

  // Load robot settings when modal opens or editingRobotId switches (avoid resetting form on 4s background polls)
  useEffect(() => {
    if (isRobotSettingsModalOpen && targetRobot) {
      const key = `${targetRobot.id}_${isRobotSettingsModalOpen}`;
      if (lastLoadedKeyRef.current !== key) {
        setForm({ ...targetRobot.settings });
        lastLoadedKeyRef.current = key;
      }
    } else if (!isRobotSettingsModalOpen) {
      lastLoadedKeyRef.current = '';
    }
  }, [isRobotSettingsModalOpen, targetRobot]);

  if (!isRobotSettingsModalOpen || !targetRobot || !form) return null;

  const handleSave = async () => {
    await updateRobotSettings(targetRobot.id, form);
    setIsRobotSettingsModalOpen(false);
  };

  const updateField = (key: keyof RobotSettings, val: any) => {
    setForm(prev => ({ ...prev, [key]: val }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-md">
      <div className="cyber-panel rounded-3xl w-full max-w-xl p-5 max-h-[90vh] flex flex-col shadow-2xl border-[#E2E8F0] dark:border-white/20">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0] dark:border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full p-0.5 bg-slate-100 dark:bg-black border border-[var(--accent-color)] glow-accent-subtle overflow-hidden">
              <img src={targetRobot.avatar} alt={targetRobot.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            </div>
            <div>
              <h2 className="text-base font-black uppercase tracking-tight text-[#0F172A] dark:text-white flex items-center gap-2">
                {targetRobot.displayName}
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 font-normal">Settings</span>
              </h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400">{targetRobot.strategy}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsRobotSettingsModalOpen(false)}
            className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <div className="mt-4 flex-1 overflow-y-auto space-y-5 pr-1">
          {/* Section 1: Lot Size & Risk Management */}
          <div>
            <h3 className="text-xs uppercase font-extrabold tracking-wider text-[var(--accent-color)] mb-2 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" /> Lot Size & Position Sizing
            </h3>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-600 dark:text-zinc-400 block mb-1">Lot Sizing Model</label>
                  <select
                    value={form.lotType}
                    onChange={(e) => updateField('lotType', e.target.value)}
                    className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white outline-none"
                  >
                    <option value="fixed">Fixed Lot Size</option>
                    <option value="risk_percent">Auto Lot (% of Equity)</option>
                  </select>
                </div>

                {form.lotType === 'risk_percent' ? (
                  <div>
                    <label className="text-slate-600 dark:text-zinc-400 block mb-1">Risk Percentage (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      max="10"
                      value={form.riskPercent}
                      onChange={(e) => updateField('riskPercent', parseFloat(e.target.value) || 1.0)}
                      className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="text-slate-600 dark:text-zinc-400 block mb-1">Active Order Volume</label>
                    <div className="w-full bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/30 rounded-xl px-3 py-2 text-emerald-700 dark:text-emerald-300 font-mono font-bold">
                      {Number(form.fixedLot || 0.01).toFixed(2)} Lots
                    </div>
                  </div>
                )}
              </div>

              {/* Interactive Lot Size Stepper & Presets */}
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-zinc-900/60 border border-[#E2E8F0] dark:border-white/10">
                <LotSizeControl
                  value={form.fixedLot}
                  lotType={form.lotType}
                  riskPercent={form.riskPercent}
                  label="Fixed Lot Size (Min 0.01 — Max 100.00)"
                  onChange={(nextLot) => {
                    setForm(prev => ({
                      ...prev,
                      fixedLot: nextLot,
                      lotType: 'fixed',
                    }));
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-600 dark:text-zinc-400 block mb-1">Max Open Trades</label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={form.maxOpenTrades}
                    onChange={(e) => updateField('maxOpenTrades', Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
                  />
                </div>

                <div>
                  <label className="text-slate-600 dark:text-zinc-400 block mb-1">Trade Direction</label>
                  <select
                    value={form.tradeDirection}
                    onChange={(e) => updateField('tradeDirection', e.target.value)}
                    className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white outline-none"
                  >
                    <option value="both">Both (Long & Short)</option>
                    <option value="buy_only">Buy Only</option>
                    <option value="sell_only">Sell Only</option>
                  </select>
                </div>
              </div>

              {/* Signal Sensitivity / Scalping Mode */}
              <div className="p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[#0F172A] dark:text-white">
                    Signal Sensitivity / Scalping Mode
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                    Aggressive triggers faster market &amp; limit/stop demo entries on immediate EMA/CRT/Straddle setups.
                  </p>
                </div>
                <div className="inline-flex rounded-xl p-0.5 bg-white dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 shrink-0">
                  <button
                    type="button"
                    onClick={() => updateField('signalSensitivity', 'normal')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase transition-colors ${
                      (form.signalSensitivity || 'normal') === 'normal'
                        ? 'bg-slate-900 dark:bg-zinc-700 text-white'
                        : 'text-slate-600 dark:text-zinc-400'
                    }`}
                  >
                    Normal
                  </button>
                  <button
                    type="button"
                    onClick={() => updateField('signalSensitivity', 'aggressive')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase transition-colors ${
                      form.signalSensitivity === 'aggressive'
                        ? 'bg-amber-500 text-black'
                        : 'text-slate-600 dark:text-zinc-400'
                    }`}
                  >
                    Aggressive (Scalp)
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: SL / TP & Trailing Stop */}
          <div>
            <h3 className="text-xs uppercase font-extrabold tracking-wider text-[var(--accent-color)] mb-2 flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5" /> Stop Loss & Profit Targets (Points)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-slate-600 dark:text-zinc-400 block mb-1">Stop Loss (Points)</label>
                <input
                  type="number"
                  min="10"
                  value={form.stopLossPoints}
                  onChange={(e) => updateField('stopLossPoints', parseInt(e.target.value, 10) || 10)}
                  className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
                />
              </div>
              <div>
                <label className="text-slate-600 dark:text-zinc-400 block mb-1">Take Profit 1</label>
                <input
                  type="number"
                  min="15"
                  value={form.takeProfit1Points}
                  onChange={(e) => updateField('takeProfit1Points', parseInt(e.target.value, 10) || 15)}
                  className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-emerald-600 dark:text-emerald-400 font-mono font-bold outline-none focus:border-[var(--accent-color)]"
                />
              </div>
              <div>
                <label className="text-slate-600 dark:text-zinc-400 block mb-1">Take Profit 2 (Optional)</label>
                <input
                  type="number"
                  value={form.takeProfit2Points || ''}
                  placeholder="e.g. 800"
                  onChange={(e) => updateField('takeProfit2Points', parseInt(e.target.value, 10) || undefined)}
                  className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-emerald-600 dark:text-emerald-400 font-mono outline-none focus:border-[var(--accent-color)]"
                />
              </div>
              <div>
                <label className="text-slate-600 dark:text-zinc-400 block mb-1">Break-Even Trigger</label>
                <input
                  type="number"
                  min="0"
                  value={form.breakEvenTriggerPoints}
                  onChange={(e) => updateField('breakEvenTriggerPoints', parseInt(e.target.value, 10) || 0)}
                  className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
                />
              </div>
              <div>
                <label className="text-slate-600 dark:text-zinc-400 block mb-1">Trailing Stop Distance</label>
                <input
                  type="number"
                  min="0"
                  value={form.trailingStopDistancePoints}
                  onChange={(e) => updateField('trailingStopDistancePoints', parseInt(e.target.value, 10) || 0)}
                  className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
                />
              </div>
              <div>
                <label className="text-slate-600 dark:text-zinc-400 block mb-1">Partial Profit (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={form.partialProfitPercent}
                  onChange={(e) => updateField('partialProfitPercent', parseInt(e.target.value, 10) || 50)}
                  className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Strategy Specific Customizations */}
          {targetRobot.id === 'crt_ai' && (
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-900/60 border border-[#E2E8F0] dark:border-white/10 space-y-3">
              <h3 className="text-xs uppercase font-extrabold tracking-wider text-[#0F172A] dark:text-white flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" /> Candle Range Theory (CRT) Rules
              </h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-slate-600 dark:text-zinc-400 block mb-1">Range Anchor Timeframe</label>
                  <select
                    value={form.crtTimeframe || '4H'}
                    onChange={(e) => updateField('crtTimeframe', e.target.value)}
                    className="w-full bg-white dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white outline-none"
                  >
                    <option value="4H">4-Hour (4H) Candle H/L</option>
                    <option value="1H">1-Hour (1H) Range</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-600 dark:text-zinc-400 block mb-1">Entry Confirmation TF</label>
                  <select
                    value={form.crtEntryTimeframe || 'M15'}
                    onChange={(e) => updateField('crtEntryTimeframe', e.target.value)}
                    className="w-full bg-white dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white outline-none"
                  >
                    <option value="M15">M15 (15 Minutes)</option>
                    <option value="M5">M5 (5 Minutes)</option>
                    <option value="M1">M1 (1 Minute Scalp)</option>
                  </select>
                </div>
              </div>
              <label className="flex items-center justify-between text-xs cursor-pointer pt-1">
                <span className="text-slate-700 dark:text-zinc-300">Detect Inverse Fair Value Gaps (IFVG)</span>
                <input
                  type="checkbox"
                  checked={form.crtDetectIFVG ?? true}
                  onChange={(e) => updateField('crtDetectIFVG', e.target.checked)}
                  className="w-4 h-4 rounded accent-[var(--accent-color)]"
                />
              </label>
            </div>
          )}

          {targetRobot.id === 'straddle_ai' && (
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-900/60 border border-[#E2E8F0] dark:border-white/10 space-y-3">
              <h3 className="text-xs uppercase font-extrabold tracking-wider text-[#0F172A] dark:text-white flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" /> Straddle Execution Architecture
              </h3>
              <div>
                <label className="text-slate-600 dark:text-zinc-400 block mb-1 text-xs">Execution Mode</label>
                <select
                  value={form.straddleMode || 'rejection_confirmed'}
                  onChange={(e) => updateField('straddleMode', e.target.value)}
                  className="w-full bg-white dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-xs text-[#0F172A] dark:text-white outline-none"
                >
                  <option value="rejection_confirmed">Rejection-Confirmed Mode (M5 Rejection + M1 Entry)</option>
                  <option value="traditional_breakout">Traditional Straddle (BUY STOP & SELL STOP)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-slate-600 dark:text-zinc-400 block mb-1">Pending Distance (Pts)</label>
                  <input
                    type="number"
                    value={form.pendingOrderDistancePoints || 120}
                    onChange={(e) => updateField('pendingOrderDistancePoints', parseInt(e.target.value, 10) || 120)}
                    className="w-full bg-white dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
                <div>
                  <label className="text-slate-600 dark:text-zinc-400 block mb-1">Order Expiry (Minutes)</label>
                  <input
                    type="number"
                    value={form.pendingOrderExpirationMinutes || 45}
                    onChange={(e) => updateField('pendingOrderExpirationMinutes', parseInt(e.target.value, 10) || 45)}
                    className="w-full bg-white dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
              </div>
            </div>
          )}

          {targetRobot.id === 'ema_ai' && (
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-900/60 border border-[#E2E8F0] dark:border-white/10 space-y-3">
              <h3 className="text-xs uppercase font-extrabold tracking-wider text-[#0F172A] dark:text-white flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" /> EMA 9/21/50 Trend & Momentum Parameters
              </h3>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <label className="text-slate-600 dark:text-zinc-400 block mb-1">Fast EMA</label>
                  <input
                    type="number"
                    value={form.emaFast || 9}
                    onChange={(e) => updateField('emaFast', parseInt(e.target.value, 10) || 9)}
                    className="w-full bg-white dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
                <div>
                  <label className="text-slate-600 dark:text-zinc-400 block mb-1">Medium EMA</label>
                  <input
                    type="number"
                    value={form.emaMedium || 21}
                    onChange={(e) => updateField('emaMedium', parseInt(e.target.value, 10) || 21)}
                    className="w-full bg-white dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
                <div>
                  <label className="text-slate-600 dark:text-zinc-400 block mb-1">Slow EMA</label>
                  <input
                    type="number"
                    value={form.emaSlow || 50}
                    onChange={(e) => updateField('emaSlow', parseInt(e.target.value, 10) || 50)}
                    className="w-full bg-white dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-slate-600 dark:text-zinc-400 block mb-1">RSI Period</label>
                  <input
                    type="number"
                    value={form.rsiPeriod || 14}
                    onChange={(e) => updateField('rsiPeriod', parseInt(e.target.value, 10) || 14)}
                    className="w-full bg-white dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
                <div>
                  <label className="text-slate-600 dark:text-zinc-400 block mb-1">RSI Threshold (50-60)</label>
                  <input
                    type="number"
                    value={form.rsiThreshold || 50}
                    onChange={(e) => updateField('rsiThreshold', parseInt(e.target.value, 10) || 50)}
                    className="w-full bg-white dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none focus:border-[var(--accent-color)]"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="mt-4 pt-3 border-t border-[#E2E8F0] dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setIsRobotSettingsModalOpen(false);
              openRobotBacktest(targetRobot.id);
            }}
            className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-zinc-900 hover:bg-slate-200 dark:hover:bg-zinc-800 border border-[#E2E8F0] dark:border-white/10 text-xs font-bold text-[#0F172A] dark:text-white flex items-center gap-1.5 transition-colors"
          >
            <FlaskConical className="w-3.5 h-3.5 text-[var(--accent-color)]" />
            Backtest Strategy
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsRobotSettingsModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-300 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-6 py-2 rounded-xl bg-[var(--accent-color)] text-white font-bold text-xs uppercase glow-accent hover:brightness-110"
            >
              Save & Sync to EA
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
