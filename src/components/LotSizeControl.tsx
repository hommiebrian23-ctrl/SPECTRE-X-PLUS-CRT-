import React, { useState, useEffect } from 'react';
import { Minus, Plus } from 'lucide-react';

export const LOT_PRESETS = [0.01, 0.05, 0.1, 0.5, 1.0];

interface LotSizeControlProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (nextLot: number) => void;
  compact?: boolean;
  disabled?: boolean;
  lotType?: 'fixed' | 'risk_percent';
  riskPercent?: number;
  showPresets?: boolean;
  label?: string;
}

function clampLot(val: number, min: number, max: number): number {
  if (!Number.isFinite(val) || val < min) return Number(min.toFixed(2));
  if (val > max) return Number(max.toFixed(2));
  return Number(val.toFixed(2));
}

export const LotSizeControl: React.FC<LotSizeControlProps> = ({
  value,
  min = 0.01,
  max = 100,
  step = 0.01,
  onChange,
  compact = false,
  disabled = false,
  lotType,
  riskPercent,
  showPresets = true,
  label,
}) => {
  const safeVal = clampLot(Number(value) || min, min, max);
  const [draft, setDraft] = useState<string>(safeVal.toFixed(2));
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    if (!isEditing) {
      setDraft(safeVal.toFixed(2));
    }
  }, [safeVal, isEditing]);

  const commitValue = (rawVal: number) => {
    const next = clampLot(rawVal, min, max);
    setDraft(next.toFixed(2));
    onChange(next);
  };

  const handleStep = (delta: number, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (disabled) return;
    const base = isEditing ? parseFloat(draft) || safeVal : safeVal;
    commitValue(Number((base + delta).toFixed(4)));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    // Allow digits and a single decimal point while typing
    if (/^\d*\.?\d{0,2}$/.test(raw)) {
      setDraft(raw);
      const parsed = parseFloat(raw);
      if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
        onChange(Number(parsed.toFixed(2)));
      }
    }
  };

  const handleBlur = () => {
    setIsEditing(false);
    const parsed = parseFloat(draft);
    if (!Number.isFinite(parsed) || parsed < min) {
      commitValue(min);
    } else if (parsed > max) {
      commitValue(max);
    } else {
      commitValue(parsed);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      (e.target as HTMLInputElement).blur();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      commitValue(safeVal + step);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      commitValue(safeVal - step);
    }
  };

  return (
    <div
      className="w-full"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {(label || lotType) && (
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            {label || 'Lot Size'}
          </span>
          {lotType && (
            <span
              className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded uppercase ${
                lotType === 'fixed'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
              }`}
            >
              {lotType === 'fixed' ? 'Fixed Lot' : `Auto ${riskPercent ?? 1}%`}
            </span>
          )}
        </div>
      )}

      {/* Stepper + Numeric Input */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={disabled || safeVal <= min}
          onClick={(e) => handleStep(-step, e)}
          aria-label="Decrease lot size by 0.01"
          className={`${
            compact ? 'w-8 h-8' : 'w-9 h-9'
          } rounded-xl bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 active:scale-95 disabled:opacity-40 border border-[#E2E8F0] dark:border-white/10 flex items-center justify-center text-[#0F172A] dark:text-white transition-all shrink-0 cursor-pointer`}
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        <div className="relative flex-1 min-w-0">
          <input
            type="text"
            inputMode="decimal"
            disabled={disabled}
            value={draft}
            onFocus={(e) => {
              e.stopPropagation();
              setIsEditing(true);
              e.target.select();
            }}
            onChange={handleInputChange}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            aria-label="Lot size"
            className={`w-full ${
              compact ? 'h-8 text-xs' : 'h-9 text-sm'
            } text-center font-mono font-bold bg-white dark:bg-zinc-950 border border-[#E2E8F0] dark:border-white/15 focus:border-[var(--accent-color)] rounded-xl text-[#0F172A] dark:text-white outline-none px-2 pr-8 transition-colors`}
          />
          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-mono uppercase text-slate-400 dark:text-zinc-500">
            LOT
          </span>
        </div>

        <button
          type="button"
          disabled={disabled || safeVal >= max}
          onClick={(e) => handleStep(step, e)}
          aria-label="Increase lot size by 0.01"
          className={`${
            compact ? 'w-8 h-8' : 'w-9 h-9'
          } rounded-xl bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 active:scale-95 disabled:opacity-40 border border-[#E2E8F0] dark:border-white/10 flex items-center justify-center text-[#0F172A] dark:text-white transition-all shrink-0 cursor-pointer`}
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Quick Presets */}
      {showPresets && (
        <div className="grid grid-cols-5 gap-1 mt-1.5">
          {LOT_PRESETS.map((preset) => {
            const isActive = Math.abs(safeVal - preset) < 0.0001 && (!lotType || lotType === 'fixed');
            return (
              <button
                key={preset}
                type="button"
                disabled={disabled || preset > max || preset < min}
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  commitValue(preset);
                }}
                className={`py-1 rounded-lg font-mono text-[10px] font-bold transition-all cursor-pointer border ${
                  isActive
                    ? 'bg-[var(--accent-color)] border-[var(--accent-color)] text-white shadow-sm'
                    : 'bg-white dark:bg-zinc-900/80 border-[#E2E8F0] dark:border-white/10 text-slate-600 dark:text-zinc-300 hover:border-[var(--accent-color)]/60 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {preset.toFixed(2)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
