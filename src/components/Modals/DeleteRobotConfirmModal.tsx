import React from 'react';
import { useTrading } from '../../context/TradingContext.tsx';
import { Trash2, AlertTriangle, X } from 'lucide-react';

export const DeleteRobotConfirmModal: React.FC = () => {
  const { isDeleteRobotModalOpen, setIsDeleteRobotModalOpen, selectedRobot, deleteRobot } = useTrading();

  if (!isDeleteRobotModalOpen) return null;

  const handleConfirm = () => {
    deleteRobot(selectedRobot.id);
    setIsDeleteRobotModalOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/80 backdrop-blur-md">
      <div className="cyber-panel rounded-3xl w-full max-w-sm p-5 shadow-2xl border-red-300 dark:border-red-500/30">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-10 h-10 rounded-2xl bg-red-50 dark:bg-red-950/80 border border-red-300 dark:border-red-500/50 flex items-center justify-center text-red-600 dark:text-red-500 shrink-0">
            <Trash2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-black uppercase tracking-tight text-[#0F172A] dark:text-white">
              Disconnect Robot?
            </h2>
            <p className="text-xs text-slate-600 dark:text-zinc-400">
              Confirm removal of <span className="text-[#0F172A] dark:text-white font-bold">{selectedRobot.displayName}</span>
            </p>
          </div>
        </div>

        <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed bg-slate-50 dark:bg-black/40 p-3 rounded-2xl border border-[#E2E8F0] dark:border-white/5 my-3">
          This will pause all active signal detection and unlink the strategy from your MT5 terminal. Any existing open positions will remain until manually managed.
        </p>

        <div className="pt-2 flex items-center justify-end gap-2 text-xs">
          <button
            onClick={() => setIsDeleteRobotModalOpen(false)}
            className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 font-semibold transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold uppercase glow-accent"
          >
            Confirm Disconnect
          </button>
        </div>
      </div>
    </div>
  );
};
