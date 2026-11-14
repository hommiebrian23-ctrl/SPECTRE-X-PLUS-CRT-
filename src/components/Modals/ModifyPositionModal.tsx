import React, { useState, useEffect } from 'react';
import { useTrading } from '../../context/TradingContext.tsx';
import { X, Edit3, Target, Shield } from 'lucide-react';

export const ModifyPositionModal: React.FC = () => {
  const { positionToModify, setPositionToModify, modifyPosition, showToast } = useTrading();

  const [sl, setSl] = useState<string>('');
  const [tp, setTp] = useState<string>('');

  useEffect(() => {
    if (positionToModify) {
      setSl(positionToModify.sl ? String(positionToModify.sl) : '');
      setTp(positionToModify.tp ? String(positionToModify.tp) : '');
    }
  }, [positionToModify]);

  if (!positionToModify) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    modifyPosition(
      positionToModify.ticket,
      sl ? parseFloat(sl) : undefined,
      tp ? parseFloat(tp) : undefined
    );
    setPositionToModify(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="cyber-panel rounded-3xl w-full max-w-sm p-5 shadow-2xl border-white/20">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div>
            <h2 className="text-base font-black uppercase tracking-tight text-white flex items-center gap-2">
              <Edit3 className="w-4 h-4 text-[var(--accent-color)]" />
              Modify #{positionToModify.ticket}
            </h2>
            <p className="text-xs text-zinc-400">
              {positionToModify.type} {positionToModify.lots} {positionToModify.symbol} @ {positionToModify.openPrice}
            </p>
          </div>
          <button 
            onClick={() => setPositionToModify(null)}
            className="p-1.5 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 text-xs">
          <div>
            <label className="text-zinc-400 block mb-1">Stop Loss (Price)</label>
            <input
              type="number"
              step="any"
              placeholder="0.00"
              value={sl}
              onChange={(e) => setSl(e.target.value)}
              className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-red-400 font-mono text-sm outline-none focus:border-red-500"
            />
          </div>

          <div>
            <label className="text-zinc-400 block mb-1">Take Profit (Price)</label>
            <input
              type="number"
              step="any"
              placeholder="0.00"
              value={tp}
              onChange={(e) => setTp(e.target.value)}
              className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-emerald-400 font-mono text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setPositionToModify(null)}
              className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[var(--accent-color)] text-white font-bold text-xs uppercase glow-accent hover:brightness-110"
            >
              Update Order
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
