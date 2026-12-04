import React, { useState, useRef } from 'react';
import { useTrading } from '../../context/TradingContext.tsx';
import { 
  X, 
  Scan, 
  Upload, 
  Sparkles, 
  AlertCircle,
  ArrowRight,
  Image as ImageIcon
} from 'lucide-react';

export const ChartScannerModal: React.FC = () => {
  const { 
    isChartScannerModalOpen, 
    setIsChartScannerModalOpen, 
    selectedRobot,
    accounts,
    showToast 
  } = useTrading();

  const [symbol, setSymbol] = useState('XAUUSD');
  const [timeframe, setTimeframe] = useState('M15');
  const [strategy, setStrategy] = useState(selectedRobot.displayName || 'CRT SMART TRADER');
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<any>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isChartScannerModalOpen) return null;

  const hasOnlineTerminal = accounts.some(a => a.terminalOnline);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageBase64(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleScan = async () => {
    if (!imageBase64) {
      setErrorMsg('Please upload a real MT5/TradingView chart screenshot before running Gemini Vision analysis.');
      return;
    }

    setIsAnalyzing(true);
    setAnalysisResult(null);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/ai/chart-scanner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol,
          timeframe,
          robotStrategy: strategy,
          imageBase64,
        })
      });

      const data = await res.json();
      if (res.ok && data.success && data.analysis) {
        setAnalysisResult(data.analysis);
        showToast(`AI Analysis generated: ${data.analysis.signal} setup on ${symbol}`);
      } else {
        const msg = data.error || 'Chart scan failed.';
        setErrorMsg(msg);
        showToast(msg);
      }
    } catch {
      const msg = 'Network error while communicating with Chart Scanner API.';
      setErrorMsg(msg);
      showToast(msg);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDispatch = () => {
    if (!hasOnlineTerminal) {
      showToast('No verified Cloud Broker account online. Sync or connect your account first.');
      return;
    }
    showToast(`Signal logged for ${symbol}. Automated execution follows active robot rules.`);
    setIsChartScannerModalOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 dark:bg-black/85 backdrop-blur-md">
      <div className="cyber-panel rounded-3xl w-full max-w-2xl p-5 max-h-[92vh] flex flex-col shadow-2xl border-[#E2E8F0] dark:border-white/20">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0] dark:border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-slate-100 dark:bg-black border border-[var(--accent-color)] glow-accent-subtle flex items-center justify-center text-[var(--accent-color)]">
              <Scan className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black uppercase tracking-tight text-[#0F172A] dark:text-white flex items-center gap-2">
                Spectre AI Chart Scanner
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[var(--accent-color)] text-white font-bold">
                  Gemini Vision
                </span>
              </h2>
              <p className="text-xs text-slate-600 dark:text-zinc-400">
                Upload a real chart screenshot to scan CRT sweeps, FVGs, and EMA momentum
              </p>
            </div>
          </div>

          <button 
            onClick={() => setIsChartScannerModalOpen(false)}
            className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="mt-4 flex-1 overflow-y-auto space-y-4 pr-1 text-xs">
          {/* Controls Bar */}
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="text-slate-600 dark:text-zinc-400 block mb-1">Target Symbol</label>
              <input
                type="text"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                placeholder="e.g. XAUUSD"
                className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none uppercase focus:border-[var(--accent-color)]"
              />
            </div>

            <div>
              <label className="text-slate-600 dark:text-zinc-400 block mb-1">Timeframe</label>
              <select
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value)}
                className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono outline-none"
              >
                <option value="M5">M5 (5 Minutes)</option>
                <option value="M15">M15 (15 Minutes)</option>
                <option value="1H">1H (1 Hour)</option>
                <option value="4H">4H (4 Hours)</option>
              </select>
            </div>

            <div>
              <label className="text-slate-600 dark:text-zinc-400 block mb-1">Strategy Model</label>
              <select
                value={strategy}
                onChange={(e) => setStrategy(e.target.value)}
                className="w-full bg-slate-50 dark:bg-zinc-900 border border-[#E2E8F0] dark:border-white/10 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white outline-none"
              >
                <option value="CRT SMART TRADER">CRT Smart Trader</option>
                <option value="SPECTRE STRADDLE">Spectre Straddle</option>
                <option value="EMA TREND SCALPER">EMA Trend Scalper</option>
              </select>
            </div>
          </div>

          {/* Real Chart Screenshot Upload */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-900/60 border border-dashed border-slate-300 dark:border-white/20 text-center">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            {imageBase64 ? (
              <div className="space-y-2.5">
                <img
                  src={imageBase64}
                  alt="Uploaded Chart"
                  className="max-h-48 mx-auto rounded-xl border border-[#E2E8F0] dark:border-white/10 object-contain"
                />
                <div className="flex items-center justify-center gap-3">
                  <span className="text-[11px] font-mono text-slate-600 dark:text-zinc-400 truncate max-w-[220px]">{fileName}</span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1 rounded-lg bg-slate-200 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-[#0F172A] dark:text-white font-semibold text-[11px] transition-colors"
                  >
                    Replace Chart
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-5 flex flex-col items-center justify-center gap-2 text-slate-600 dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white transition-colors"
              >
                <div className="w-11 h-11 rounded-2xl bg-white dark:bg-black/70 border border-[#E2E8F0] dark:border-white/10 flex items-center justify-center text-[var(--accent-color)] shadow-sm">
                  <Upload className="w-5 h-5" />
                </div>
                <span className="font-bold text-[#0F172A] dark:text-white text-xs">Upload MT5 / TradingView Chart Screenshot</span>
                <span className="text-[11px] text-slate-500 dark:text-zinc-500">PNG, JPG, or WEBP candlestick snapshot</span>
              </button>
            )}
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-500/40 text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Trigger Scan Button */}
          <button
            onClick={handleScan}
            disabled={isAnalyzing || !imageBase64}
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
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-black/60 border border-[var(--accent-color)]/60 glow-border space-y-3.5">
              <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0] dark:border-white/10">
                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-1 rounded-full text-xs font-black uppercase ${
                    analysisResult.signal === 'BUY' ? 'bg-emerald-500 text-black' : 'bg-red-500 text-white'
                  }`}>
                    {analysisResult.signal} SETUP
                  </span>
                  <span className="text-[#0F172A] dark:text-white font-bold">{analysisResult.setup}</span>
                </div>
                <span className="font-mono text-xs text-emerald-600 dark:text-emerald-400 font-bold">
                  Confidence: {analysisResult.confidence}%
                </span>
              </div>

              {/* Key Price Levels */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
                <div className="bg-white dark:bg-zinc-900/90 border border-[#E2E8F0] dark:border-transparent p-2 rounded-xl">
                  <span className="text-[10px] text-slate-500 dark:text-zinc-500 block font-sans">Entry Price</span>
                  <span className="text-[#0F172A] dark:text-white font-bold">{analysisResult.keyLevels?.entryPrice}</span>
                </div>
                <div className="bg-white dark:bg-zinc-900/90 border border-[#E2E8F0] dark:border-transparent p-2 rounded-xl">
                  <span className="text-[10px] text-slate-500 dark:text-zinc-500 block font-sans">Stop Loss</span>
                  <span className="text-red-600 dark:text-red-400 font-bold">{analysisResult.keyLevels?.stopLoss}</span>
                </div>
                <div className="bg-white dark:bg-zinc-900/90 border border-[#E2E8F0] dark:border-transparent p-2 rounded-xl">
                  <span className="text-[10px] text-slate-500 dark:text-zinc-500 block font-sans">Take Profit 1</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">{analysisResult.keyLevels?.takeProfit1}</span>
                </div>
                <div className="bg-white dark:bg-zinc-900/90 border border-[#E2E8F0] dark:border-transparent p-2 rounded-xl">
                  <span className="text-[10px] text-slate-500 dark:text-zinc-500 block font-sans">Take Profit 2</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">{analysisResult.keyLevels?.takeProfit2}</span>
                </div>
              </div>

              {/* Market Structure & Recommendation */}
              <div className="space-y-1.5 text-slate-700 dark:text-zinc-300">
                <p><strong>Structure:</strong> {analysisResult.marketStructure}</p>
                <p><strong>Action Plan:</strong> {analysisResult.recommendation}</p>
              </div>

              {/* Dispatch to EA Button */}
              <div className="pt-2 flex justify-end">
                <button
                  onClick={handleDispatch}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs uppercase flex items-center gap-1.5 shadow-lg shadow-emerald-950/20 dark:shadow-emerald-950/40"
                >
                  {hasOnlineTerminal ? 'Apply Signal to MT5 Terminal' : 'MT5 Terminal Offline'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
