import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext.tsx';
import { X, Search, Check, Plus, AlertCircle, TrendingUp } from 'lucide-react';

export const SymbolSelectorModal: React.FC = () => {
  const { 
    isSymbolModalOpen, 
    setIsSymbolModalOpen, 
    symbols, 
    toggleSymbolEnabled, 
    selectedRobot,
    updateRobotSymbols,
    showToast
  } = useTrading();

  const [search, setSearch] = useState('');
  const [customSymbol, setCustomSymbol] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('All');

  if (!isSymbolModalOpen) return null;

  const categories = ['All', 'Metals', 'Crypto', 'Indices', 'Forex', 'Synthetics'];

  const mergedSymbols = [
    ...symbols,
    ...selectedRobot.assignedSymbols
      .filter(sym => !symbols.some(s => s.symbol === sym))
      .map(sym => ({
        symbol: sym,
        displayName: 'Custom Broker Instrument',
        category: 'Forex' as const,
        digits: 5,
        pointSize: 0.00001,
        minLot: 0.01,
        maxLot: 100,
        lotStep: 0.01,
        bid: null,
        ask: null,
        spread: null,
        enabled: true,
      }))
  ];

  const filtered = mergedSymbols.filter(s => {
    const matchCat = activeCategory === 'All' || s.category === activeCategory;
    const matchSearch = s.symbol.toLowerCase().includes(search.toLowerCase()) || 
                        s.displayName.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const handleAddCustom = () => {
    if (!customSymbol.trim()) return;
    const symUpper = customSymbol.trim().toUpperCase();
    if (!selectedRobot.assignedSymbols.includes(symUpper)) {
      updateRobotSymbols(selectedRobot.id, [...selectedRobot.assignedSymbols, symUpper]);
      showToast(`Added ${symUpper} to ${selectedRobot.displayName}`);
      setCustomSymbol('');
    }
  };

  const toggleRobotSymbol = (sym: string) => {
    let updated: string[];
    if (selectedRobot.assignedSymbols.includes(sym)) {
      updated = selectedRobot.assignedSymbols.filter(s => s !== sym);
    } else {
      updated = [...selectedRobot.assignedSymbols, sym];
    }
    updateRobotSymbols(selectedRobot.id, updated);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="cyber-panel rounded-3xl w-full max-w-lg p-5 max-h-[90vh] flex flex-col shadow-2xl border-white/20">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div>
            <h2 className="text-base font-black uppercase tracking-wider text-white flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-[var(--accent-color)]" />
              Trading Symbols Selection
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Target instruments for <span className="text-[var(--accent-color)] font-bold">{selectedRobot.displayName}</span>
            </p>
          </div>
          <button 
            onClick={() => setIsSymbolModalOpen(false)}
            className="p-2 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Custom Broker Symbol Input */}
        <div className="mt-3 space-y-2">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-3 text-zinc-500" />
            <input
              type="text"
              placeholder="Search symbol (e.g. XAUUSD, US30, BTC)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-zinc-900 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[var(--accent-color)]"
            />
          </div>

          {/* Add custom broker symbol with suffix (e.g. XAUUSDm, BTCUSD.a) */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Custom broker symbol with suffix (e.g. XAUUSDm, Vol75_1s)..."
              value={customSymbol}
              onChange={(e) => setCustomSymbol(e.target.value)}
              className="flex-1 bg-zinc-900 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white uppercase placeholder-zinc-500 outline-none"
            />
            <button
              onClick={handleAddCustom}
              className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white flex items-center gap-1 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto py-1 scrollbar-none">
            {categories.map(cat => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  activeCategory === cat
                    ? 'bg-[var(--accent-color)] text-white'
                    : 'bg-zinc-900 text-zinc-400 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Symbols List */}
        <div className="mt-3 flex-1 overflow-y-auto space-y-1.5 pr-1 max-h-72">
          {filtered.map(s => {
            const isAssigned = selectedRobot.assignedSymbols.includes(s.symbol);

            return (
              <div
                key={s.symbol}
                onClick={() => toggleRobotSymbol(s.symbol)}
                className={`flex items-center justify-between p-2.5 rounded-xl cursor-pointer transition-all border ${
                  isAssigned
                    ? 'bg-zinc-900 border-[var(--accent-color)] text-white'
                    : 'bg-black/40 border-white/5 text-zinc-300 hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                    isAssigned ? 'bg-[var(--accent-color)] border-[var(--accent-color)] text-white' : 'border-zinc-700'
                  }`}>
                    {isAssigned && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold font-mono text-sm tracking-wide text-white">{s.symbol}</span>
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-zinc-800 text-zinc-400 font-sans">{s.category}</span>
                    </div>
                    <span className="text-[11px] text-zinc-400">{s.displayName}</span>
                  </div>
                </div>

                <div className="text-right font-mono text-xs">
                  <span className={`block ${s.bid !== null ? 'text-zinc-200' : 'text-zinc-500 text-[10px]'}`}>
                    {s.bid !== null ? s.bid : 'Awaiting MT5'}
                  </span>
                  <span className="text-[10px] text-zinc-500">
                    {s.spread !== null ? `Spread: ${s.spread}` : 'Not synced'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between">
          <span className="text-xs text-zinc-400">
            Selected for {selectedRobot.displayName}: <strong className="text-white font-mono">{selectedRobot.assignedSymbols.length}</strong>
          </span>

          <button
            onClick={() => setIsSymbolModalOpen(false)}
            className="px-5 py-2 rounded-xl bg-[var(--accent-color)] text-white font-bold text-xs uppercase glow-accent hover:brightness-110"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
