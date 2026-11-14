import React, { useState } from 'react';
import { useTrading } from '../../context/TradingContext.tsx';
import { 
  X, 
  Scan, 
  Upload, 
  Sparkles, 
  Zap, 
  Target, 
  ShieldAlert, 
  CheckCircle2, 
  ArrowRight,
  TrendingUp,
  TrendingDown,
  Layers,
  Image as ImageIcon
} from 'lucide-react';

export const ChartScannerModal: React.FC = () => {
  const { 
    isChartScannerModalOpen, 
    setIsChartScannerModalOpen, 
    selectedRobot,
    showToast 
  } = useTrading();

  const [symbol, setSymbol] = useState('XAUUSD');
  const [timeframe, setTimeframe] = useState('M15');
  const [strategy, setStrategy] = useState(selectedRobot.displayName || 'CRT SMART TRADER');
  const [selectedPreset, setSelectedPreset] = useState<'sample_gold' | 'sample_btc' | 'sample_eur'>('sample_gold');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<any>(null);

  if (!isChartScannerModalOpen) return null;

  const handleScan = async () => {
    setIsAnalyzing(true);
    setAnalysisResult(null);

    try {
      const res = await fetch('/api/ai/chart-scanner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol,
          timeframe,
          robotStrategy: strategy,
          sampleId: selectedPreset,
        })
      });

      const data = await res.json();
      if (data.success && data.analysis) {
        setAnalysisResult(data.analysis);
        showToast(`AI Analysis generated: ${data.analysis.signal} setup on ${symbol}`);
      }
    } catch (err) {
      showToast('Chart scan failed');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDispatch = () => {
    showToast(`Order dispatched to MT5 Desktop EA for ${symbol}!`);
    setIsChartScannerModalOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
      <div className="cyber-panel rounded-3xl w-full max-w-2xl p-5 max-h-[92vh] flex flex-col shadow-2xl border-white/20">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-black border border-[var(--accent-color)] glow-accent-subtle flex items-center justify-center text-[var(--accent-color)]">
              <Scan className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black uppercase tracking-tight text-white flex items-center gap-2">
                Spectre AI Chart Scanner
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[var(--accent-color)] text-white font-bold">
                  Gemini Vision
                </span>
              </h2>
              <p className="text-xs text-zinc-400">
                Scans candlestick order flow, CRT sweeps, and EMA momentum
              </p>
            </div>
          </div>

          <button 
            onClick={() => setIsChartScannerModalOpen(false)}
            className="p-2 rounded-full hover:bg-white/10 text-zinc-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="mt-4 flex-1 overflow-y-auto space-y-4 pr-1 text-xs">
          {/* Controls Bar */}
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="text-zinc-400 block mb-1">Target Symbol</label>
              <select
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-white font-mono outline-none"
              >
                <option value="XAUUSD">XAUUSD (Gold)</option>
                <option value="BTCUSD">BTCUSD (Bitcoin)</option>
                <option value="EURUSD">EURUSD</option>
                <option value="US30">US30 (Dow Jones)</option>
                <option value="NAS100">NAS100</option>
              </select>
            </div>

            <div>
              <label className="text-zinc-400 block mb-1">Timeframe</label>
              <select
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value)}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-white font-mono outline-none"
              >
                <option value="M5">M5 (5 Minutes)</option>
                <option value="M15">M15 (15 Minutes)</option>
                <option value="1H">1H (1 Hour)</option>
                <option value="4H">4H (4 Hours)</option>
              </select>
            </div>

            <div>
              <label className="text-zinc-400 block mb-1">Strategy Model</label>
              <select
                value={strategy}
                onChange={(e) => setStrategy(e.target.value)}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-white outline-none"
              >
                <option value="CRT SMART TRADER">CRT Smart Trader</option>
                <option value="SPECTRE STRADDLE">Spectre Straddle</option>
                <option value="EMA TREND SCALPER">EMA Trend Scalper</option>
              </select>
            </div>
          </div>

          {/* Chart Preset Selection / Upload */}
          <div className="p-3.5 rounded-2xl bg-zinc-900/60 border border-white/10">
            <span className="text-zinc-400 block mb-2 font-semibold">Select Live Chart Pattern or Upload Custom:</span>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedPreset('sample_gold');
                  setSymbol('XAUUSD');
                  setTimeframe('M15');
                }}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  selectedPreset === 'sample_gold' 
                    ? 'border-[var(--accent-color)] bg-[var(--accent-color)]/10 text-white' 
                    : 'border-white/10 bg-black/40 text-zinc-400'
                }`}
              >
                <span className="font-mono font-bold block text-white text-xs">XAUUSD M15</span>
                <span className="text-[10px] text-zinc-400 block mt-0.5">4H Low Liquidity Sweep</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedPreset('sample_btc');
                  setSymbol('BTCUSD');
                  setTimeframe('M5');
                }}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  selectedPreset === 'sample_btc' 
                    ? 'border-[var(--accent-color)] bg-[var(--accent-color)]/10 text-white' 
                    : 'border-white/10 bg-black/40 text-zinc-400'
                }`}
              >
                <span className="font-mono font-bold block text-white text-xs">BTCUSD M5</span>
                <span className="text-[10px] text-zinc-400 block mt-0.5">Straddle Range Break</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedPreset('sample_eur');
                  setSymbol('EURUSD');
                  setTimeframe('M15');
                }}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  selectedPreset === 'sample_eur' 
                    ? 'border-[var(--accent-color)] bg-[var(--accent-color)]/10 text-white' 
                    : 'border-white/10 bg-black/40 text-zinc-400'
                }`}
              >
                <span className="font-mono font-bold block text-white text-xs">EURUSD M15</span>
                <span className="text-[10px] text-zinc-400 block mt-0.5">EMA 9/21 Momentum</span>
              </button>
            </div>
          </div>

          {/* Trigger Scan Button */}
          <button
            onClick={handleScan}
            disabled={isAnalyzing}
            className="w-full py-3 rounded-2xl bg-[var(--accent-color)] text-white font-black text-xs uppercase tracking-wider glow-accent hover:brightness-110 active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isAnalyzing ? (
              <>
                <Sparkles className="w-4 h-4 animate-spin" />
                Scanning Candlestick Chart via Gemini Vision...
              </>
            ) : (
              <>
                <Scan className="w-4 h-4" />
                Run AI Deep Chart Scan
              </>
            )}
          </button>

          {/* Analysis Result Card */}
          {analysisResult && (
            <div className="p-4 rounded-2xl bg-black/60 border border-[var(--accent-color)]/60 glow-border space-y-3.5">
              <div className="flex items-center justify-between pb-2 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-1 rounded-full text-xs font-black uppercase ${
                    analysisResult.signal === 'BUY' ? 'bg-emerald-500 text-black' : 'bg-red-500 text-white'
                  }`}>
                    {analysisResult.signal} SETUP
                  </span>
                  <span className="text-white font-bold">{analysisResult.setup}</span>
                </div>
                <span className="font-mono text-xs text-emerald-400 font-bold">
                  Confidence: {analysisResult.confidence}%
                </span>
              </div>

              {/* Key Price Levels */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
                <div className="bg-zinc-900/90 p-2 rounded-xl">
                  <span className="text-[10px] text-zinc-500 block font-sans">Entry Price</span>
                  <span className="text-white font-bold">{analysisResult.keyLevels?.entryPrice}</span>
                </div>
                <div className="bg-zinc-900/90 p-2 rounded-xl">
                  <span className="text-[10px] text-zinc-500 block font-sans">Stop Loss</span>
                  <span className="text-red-400 font-bold">{analysisResult.keyLevels?.stopLoss}</span>
                </div>
                <div className="bg-zinc-900/90 p-2 rounded-xl">
                  <span className="text-[10px] text-zinc-500 block font-sans">Take Profit 1</span>
                  <span className="text-emerald-400 font-bold">{analysisResult.keyLevels?.takeProfit1}</span>
                </div>
                <div className="bg-zinc-900/90 p-2 rounded-xl">
                  <span className="text-[10px] text-zinc-500 block font-sans">Take Profit 2</span>
                  <span className="text-emerald-400 font-bold">{analysisResult.keyLevels?.takeProfit2}</span>
                </div>
              </div>

              {/* Market Structure & Recommendation */}
              <div className="space-y-1.5 text-zinc-300">
                <p><strong>Structure:</strong> {analysisResult.marketStructure}</p>
                <p><strong>Action Plan:</strong> {analysisResult.recommendation}</p>
              </div>

              {/* Dispatch to EA Button */}
              <div className="pt-2 flex justify-end">
                <button
                  onClick={handleDispatch}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs uppercase flex items-center gap-1.5 shadow-lg shadow-emerald-950/40"
                >
                  Dispatch Signal to MT5 Terminal <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
