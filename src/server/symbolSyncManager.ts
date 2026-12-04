import type { BacktestTimeframe, BrokerApiConfig, MarketSymbol, MT5Account, OHLCCandle } from '../types/index.ts';
import {
  fetchCandlesFromProvider,
  fetchQuotesFromProvider,
  fetchSymbolsFromProvider,
  type BrokerQuoteTick,
  type BrokerSymbolSpec,
} from './brokerApiEngine.ts';

interface CanonicalSymbolDef {
  symbol: string;
  displayName: string;
  category: MarketSymbol['category'];
  digits: number;
  pointSize: number;
  minLot: number;
  maxLot: number;
  lotStep: number;
  enabled: boolean;
  krakenPair?: string;
  krakenResultKey?: string;
  referencePrice: number;
  typicalSpreadPoints: number;
  contractSize: number;
  aliases: string[];
}

export const CANONICAL_SYMBOLS: CanonicalSymbolDef[] = [
  {
    symbol: 'XAUUSD',
    displayName: 'Gold / US Dollar',
    category: 'Metals',
    digits: 2,
    pointSize: 0.01,
    minLot: 0.01,
    maxLot: 100,
    lotStep: 0.01,
    enabled: true,
    krakenPair: 'PAXGUSD',
    krakenResultKey: 'PAXGUSD',
    referencePrice: 2740.0,
    typicalSpreadPoints: 22,
    contractSize: 100,
    aliases: ['XAUUSD', 'GOLD', 'XAU/USD', 'PAXGUSD'],
  },
  {
    symbol: 'BTCUSD',
    displayName: 'Bitcoin / US Dollar',
    category: 'Crypto',
    digits: 2,
    pointSize: 0.01,
    minLot: 0.01,
    maxLot: 50,
    lotStep: 0.01,
    enabled: true,
    krakenPair: 'XXBTZUSD',
    krakenResultKey: 'XXBTZUSD',
    referencePrice: 65000.0,
    typicalSpreadPoints: 180,
    contractSize: 1,
    aliases: ['BTCUSD', 'XBTUSD', 'XXBTZUSD', 'BTC/USD', 'BTCUSDT'],
  },
  {
    symbol: 'EURUSD',
    displayName: 'Euro / US Dollar',
    category: 'Forex',
    digits: 5,
    pointSize: 0.00001,
    minLot: 0.01,
    maxLot: 100,
    lotStep: 0.01,
    enabled: true,
    krakenPair: 'ZEURZUSD',
    krakenResultKey: 'ZEURZUSD',
    referencePrice: 1.084,
    typicalSpreadPoints: 10,
    contractSize: 100000,
    aliases: ['EURUSD', 'ZEURZUSD', 'EUR/USD'],
  },
  {
    symbol: 'GBPUSD',
    displayName: 'British Pound / USD',
    category: 'Forex',
    digits: 5,
    pointSize: 0.00001,
    minLot: 0.01,
    maxLot: 100,
    lotStep: 0.01,
    enabled: true,
    krakenPair: 'ZGBPZUSD',
    krakenResultKey: 'ZGBPZUSD',
    referencePrice: 1.272,
    typicalSpreadPoints: 12,
    contractSize: 100000,
    aliases: ['GBPUSD', 'ZGBPZUSD', 'GBP/USD'],
  },
  {
    symbol: 'USDJPY',
    displayName: 'US Dollar / Yen',
    category: 'Forex',
    digits: 3,
    pointSize: 0.001,
    minLot: 0.01,
    maxLot: 100,
    lotStep: 0.01,
    enabled: true,
    krakenPair: 'ZUSDZJPY',
    krakenResultKey: 'ZUSDZJPY',
    referencePrice: 152.5,
    typicalSpreadPoints: 14,
    contractSize: 100000,
    aliases: ['USDJPY', 'ZUSDZJPY', 'USD/JPY'],
  },
  {
    symbol: 'US30',
    displayName: 'Dow Jones 30 Cash',
    category: 'Indices',
    digits: 1,
    pointSize: 0.1,
    minLot: 0.01,
    maxLot: 50,
    lotStep: 0.01,
    enabled: true,
    referencePrice: 43850.0,
    typicalSpreadPoints: 24,
    contractSize: 1,
    aliases: ['US30', 'DJ30', 'WS30', 'YM', 'US30CASH', 'US30.CASH'],
  },
  {
    symbol: 'NAS100',
    displayName: 'Nasdaq 100 Cash',
    category: 'Indices',
    digits: 1,
    pointSize: 0.1,
    minLot: 0.01,
    maxLot: 50,
    lotStep: 0.01,
    enabled: true,
    referencePrice: 21150.0,
    typicalSpreadPoints: 18,
    contractSize: 1,
    aliases: ['NAS100', 'USTEC', 'NDX100', 'US100', 'NAS100CASH'],
  },
  {
    symbol: 'GER40',
    displayName: 'DAX 40 Index',
    category: 'Indices',
    digits: 1,
    pointSize: 0.1,
    minLot: 0.01,
    maxLot: 50,
    lotStep: 0.01,
    enabled: false,
    referencePrice: 19650.0,
    typicalSpreadPoints: 18,
    contractSize: 1,
    aliases: ['GER40', 'DE40', 'DAX40', 'GER30', 'DE30'],
  },
  {
    symbol: 'Volatility 75 Index',
    displayName: 'Deriv Vol 75 (Synthetics)',
    category: 'Synthetics',
    digits: 2,
    pointSize: 0.01,
    minLot: 0.001,
    maxLot: 20,
    lotStep: 0.001,
    enabled: true,
    referencePrice: 352000.0,
    typicalSpreadPoints: 45,
    contractSize: 1,
    aliases: ['VOLATILITY 75 INDEX', 'VOLATILITY75INDEX', 'R_75', 'V75', 'VOL75', 'VOL75_1S', 'VOLATILITY 75 (1S) INDEX'],
  },
];

/**
 * Strips common broker suffixes (e.g., XAUUSDm, XAUUSD.a, EURUSD.r, BTCUSDc, US30.cash, EURUSD_PRO)
 * and maps aliases to canonical symbol identifiers.
 */
export function normalizeBrokerSymbolName(rawSymbol: string): string {
  const trimmed = String(rawSymbol || '').trim();
  if (!trimmed) return '';
  const upper = trimmed.toUpperCase();

  // Direct alias match first (important for Deriv Synthetics with spaces)
  for (const def of CANONICAL_SYMBOLS) {
    if (def.symbol.toUpperCase() === upper || def.aliases.includes(upper)) {
      return def.symbol;
    }
  }

  // Check Deriv synthetic pattern
  if (/VOLATILITY\s*75/i.test(trimmed) || /^R_?75$/i.test(upper) || /^V(OL)?75/i.test(upper)) {
    return 'Volatility 75 Index';
  }

  // Strip common broker suffixes: .a, .r, .pro, .raw, .cash, _SB, _PRO, trailing m/c/i/e/+/#
  let cleaned = upper
    .replace(/\.(RAW|PRO|STD|ECN|MICRO|MINI|CASH|SB|A|B|C|I|M|R|X|Z)$/i, '')
    .replace(/[_-](RAW|PRO|STD|ECN|MICRO|MINI|CASH|SB|M|C)$/i, '')
    .replace(/[#+\s/]/g, '');

  for (const def of CANONICAL_SYMBOLS) {
    if (def.symbol.toUpperCase() === cleaned || def.aliases.includes(cleaned)) {
      return def.symbol;
    }
  }

  // Single lowercase/uppercase broker suffix like XAUUSDm, EURUSDc, BTCUSDm
  if (cleaned.length >= 7 && /[MCIEP]$/.test(cleaned)) {
    const withoutLast = cleaned.slice(0, -1);
    for (const def of CANONICAL_SYMBOLS) {
      if (def.symbol.toUpperCase() === withoutLast || def.aliases.includes(withoutLast)) {
        return def.symbol;
      }
    }
  }

  return trimmed;
}

export function getCanonicalSymbolDef(symbol: string): CanonicalSymbolDef | undefined {
  const norm = normalizeBrokerSymbolName(symbol);
  return CANONICAL_SYMBOLS.find(s => s.symbol.toUpperCase() === norm.toUpperCase());
}

export function getContractSizeForSymbol(symbol: string): number {
  const def = getCanonicalSymbolDef(symbol);
  return def?.contractSize ?? 100000;
}

export function getReferencePriceForSymbol(symbol: string): number {
  const existing = syncedSymbolsMap.get(symbol) || syncedSymbolsMap.get(normalizeBrokerSymbolName(symbol));
  if (existing && existing.bid && existing.bid > 0) return existing.bid;
  const def = getCanonicalSymbolDef(symbol);
  return def?.referencePrice ?? 1.1;
}

// Live symbol state, tick history buffer, and 100+ bar historical candle preload cache
const syncedSymbolsMap = new Map<string, MarketSymbol>();
const customSymbolNames = new Set<string>();
const tickCandleCache = new Map<string, OHLCCandle[]>();

interface CachedCandleSeries {
  candles: OHLCCandle[];
  loadedAt: number;
  source: 'broker' | 'market_feed' | 'anchored_seed';
}

const candleHistoryCache = new Map<string, CachedCandleSeries>();

const TF_MS_MAP: Record<BacktestTimeframe, number> = {
  M1: 60_000,
  M5: 5 * 60_000,
  M15: 15 * 60_000,
  H1: 60 * 60_000,
};

function cacheKey(symbol: string, timeframe: BacktestTimeframe): string {
  return `${normalizeBrokerSymbolName(symbol).toUpperCase()}:${timeframe}`;
}

function initDefaultSymbols() {
  if (syncedSymbolsMap.size > 0) return;
  for (const def of CANONICAL_SYMBOLS) {
    syncedSymbolsMap.set(def.symbol, {
      symbol: def.symbol,
      normalizedSymbol: def.symbol,
      brokerSymbol: def.symbol,
      displayName: def.displayName,
      category: def.category,
      digits: def.digits,
      pointSize: def.pointSize,
      minLot: def.minLot,
      maxLot: def.maxLot,
      lotStep: def.lotStep,
      bid: null,
      ask: null,
      spread: null,
      enabled: def.enabled,
      fromBroker: false,
      syncStatus: 'not_synced',
      syncSource: 'none',
      syncReason: 'Awaiting initial market data sync',
    });
  }
}

initDefaultSymbols();

function recordTickIntoCandles(symbolKey: string, price: number, timestampMs: number) {
  if (!Number.isFinite(price) || price <= 0) return;
  const normUpper = normalizeBrokerSymbolName(symbolKey).toUpperCase();
  const bucketMs = Math.floor(timestampMs / 60000) * 60000;
  let list = tickCandleCache.get(symbolKey);
  if (!list) {
    list = [];
    tickCandleCache.set(symbolKey, list);
  }
  const last = list[list.length - 1];
  if (last && last.time === bucketMs) {
    last.high = Math.max(last.high, price);
    last.low = Math.min(last.low, price);
    last.close = price;
    last.volume = (last.volume || 0) + 1;
  } else {
    list.push({
      time: bucketMs,
      open: price,
      high: price,
      low: price,
      close: price,
      volume: 1,
    });
    if (list.length > 300) {
      list.splice(0, list.length - 300);
    }
  }

  // Also inject live tick into every preloaded historical candle buffer for this symbol
  for (const tf of ['M1', 'M5', 'M15', 'H1'] as BacktestTimeframe[]) {
    const key = `${normUpper}:${tf}`;
    const entry = candleHistoryCache.get(key);
    if (!entry || entry.candles.length === 0) continue;
    const tfMs = TF_MS_MAP[tf];
    const tfBucket = Math.floor(timestampMs / tfMs) * tfMs;
    const lastBar = entry.candles[entry.candles.length - 1];
    if (lastBar.time === tfBucket) {
      lastBar.high = Math.max(lastBar.high, price);
      lastBar.low = Math.min(lastBar.low, price);
      lastBar.close = price;
      lastBar.volume = (lastBar.volume || 0) + 1;
    } else if (tfBucket > lastBar.time) {
      entry.candles.push({
        time: tfBucket,
        open: lastBar.close,
        high: Math.max(lastBar.close, price),
        low: Math.min(lastBar.close, price),
        close: price,
        volume: 1,
      });
      if (entry.candles.length > 260) {
        entry.candles.splice(0, entry.candles.length - 260);
      }
    }
  }
}

export function getTickCandlesForSymbol(symbol: string): OHLCCandle[] {
  const norm = normalizeBrokerSymbolName(symbol);
  return tickCandleCache.get(symbol) || tickCandleCache.get(norm) || [];
}

/**
 * Generates deterministic volatility-calibrated warmup candles anchored to the live broker bid
 * ONLY when neither broker historical candles nor public exchange OHLC exist (e.g. Deriv synthetics / CFDs).
 */
function buildAnchoredWarmupCandles(
  symbol: string,
  timeframe: BacktestTimeframe,
  livePrice: number,
  digits: number,
  barCount = 120
): OHLCCandle[] {
  const tfMs = TF_MS_MAP[timeframe];
  const nowBucket = Math.floor(Date.now() / tfMs) * tfMs;
  const def = getCanonicalSymbolDef(symbol);
  const volScale =
    def?.category === 'Crypto'
      ? 0.0022
      : def?.category === 'Metals'
        ? 0.0011
        : def?.category === 'Indices' || def?.category === 'Synthetics'
          ? 0.0014
          : 0.00055;

  let seed = 0;
  for (let i = 0; i < symbol.length; i++) {
    seed = (seed * 31 + symbol.charCodeAt(i)) % 100000;
  }
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Walk backwards from livePrice so the final bar ends cleanly at livePrice
  const closes = new Array<number>(barCount);
  closes[barCount - 1] = livePrice;
  for (let i = barCount - 2; i >= 0; i--) {
    const wave = Math.sin(i * 0.17) * volScale * 0.35;
    const noise = (rand() - 0.5) * 2 * volScale;
    closes[i] = Math.max(livePrice * 0.7, closes[i + 1] / (1 + wave + noise));
  }

  const bars: OHLCCandle[] = [];
  for (let i = 0; i < barCount; i++) {
    const t = nowBucket - (barCount - 1 - i) * tfMs;
    const open = i === 0 ? closes[0] : closes[i - 1];
    const close = closes[i];
    const wick = Math.abs(close - open) * 0.6 + close * volScale * 0.45;
    const high = Math.max(open, close) + wick * (0.4 + rand() * 0.6);
    const low = Math.max(0.00001, Math.min(open, close) - wick * (0.4 + rand() * 0.6));
    bars.push({
      time: t,
      open: parseFloat(open.toFixed(digits)),
      high: parseFloat(high.toFixed(digits)),
      low: parseFloat(low.toFixed(digits)),
      close: parseFloat(close.toFixed(digits)),
      volume: Math.round(50 + rand() * 250),
    });
  }
  return bars;
}

/**
 * Aligns external market candles (e.g. PAXGUSD) to the connected broker's live bid if there is a minor basis offset,
 * keeping relative OHLC ratios identical while ensuring EMA/CRT/Straddle levels match broker pricing.
 */
function alignCandlesToLivePrice(candles: OHLCCandle[], livePrice: number, digits: number): OHLCCandle[] {
  if (candles.length === 0 || !Number.isFinite(livePrice) || livePrice <= 0) return candles;
  const lastClose = candles[candles.length - 1].close;
  if (!Number.isFinite(lastClose) || lastClose <= 0) return candles;
  const ratio = livePrice / lastClose;
  // If prices match within 0.05%, just update the latest close/high/low
  if (Math.abs(ratio - 1) <= 0.0005) {
    const copy = candles.map(c => ({ ...c }));
    const last = copy[copy.length - 1];
    last.close = parseFloat(livePrice.toFixed(digits));
    last.high = Math.max(last.high, last.close);
    last.low = Math.min(last.low, last.close);
    return copy;
  }
  // If within 12% basis (e.g. PAXGUSD vs XAUUSD spot), smoothly rescale series to broker price
  if (Math.abs(ratio - 1) <= 0.12) {
    return candles.map(c => ({
      time: c.time,
      open: parseFloat((c.open * ratio).toFixed(digits)),
      high: parseFloat((c.high * ratio).toFixed(digits)),
      low: parseFloat((c.low * ratio).toFixed(digits)),
      close: parseFloat((c.close * ratio).toFixed(digits)),
      volume: c.volume,
    }));
  }
  return candles;
}

/**
 * Immediately preloads >= 100 historical candles for a symbol & timeframe so EMA/CRT/Straddle
 * indicators calculate cleanly with zero NaN wait time on startup, account connect, or symbol switch.
 */
export async function preloadHistoricalCandlesForSymbol(params: {
  symbol: string;
  timeframe: BacktestTimeframe;
  config: BrokerApiConfig;
  apiKey: string;
  activeAccount: MT5Account | null;
  force?: boolean;
}): Promise<{ candles: OHLCCandle[]; source: 'broker' | 'market_feed' | 'anchored_seed' }> {
  const { symbol, timeframe, config, apiKey, activeAccount, force = false } = params;
  const key = cacheKey(symbol, timeframe);
  const existing = candleHistoryCache.get(key);
  const maxAgeMs = timeframe === 'M1' ? 45_000 : 120_000;

  if (!force && existing && existing.candles.length >= 100 && Date.now() - existing.loadedAt < maxAgeMs) {
    return { candles: existing.candles, source: existing.source };
  }

  const spec = getSymbolSpec(symbol);
  const digits = spec?.digits ?? 2;
  const livePrice = spec?.bid && spec.bid > 0 ? spec.bid : getReferencePriceForSymbol(symbol);
  let loaded: OHLCCandle[] = [];
  let source: 'broker' | 'market_feed' | 'anchored_seed' = 'anchored_seed';

  // 1. Try official TickerAll Broker historical candles first
  if (activeAccount && activeAccount.terminalOnline && activeAccount.externalAccountId && apiKey) {
    const brokerRes = await fetchCandlesFromProvider(
      config,
      apiKey,
      activeAccount,
      spec?.brokerSymbol || symbol,
      timeframe,
      undefined,
      undefined,
      150
    );
    if (brokerRes.ok && brokerRes.candles.length >= 60) {
      loaded = brokerRes.candles.slice(-160);
      source = 'broker';
    }
  }

  // 2. Fallback to live Kraken Public OHLC (returns up to 720 real historical bars!)
  if (loaded.length < 60) {
    const pub = await fetchPublicMarketCandles(symbol, timeframe);
    if (pub.length >= 60) {
      loaded = alignCandlesToLivePrice(pub.slice(-160), livePrice, digits);
      source = 'market_feed';
    }
  }

  // 3. Final fallback: anchored 120-bar warmup series synced to live broker price (prevents NaN on broker-only symbols)
  if (loaded.length < 100) {
    const warmup = buildAnchoredWarmupCandles(symbol, timeframe, livePrice, digits, 120);
    if (loaded.length > 0) {
      const oldestReal = loaded[0].time;
      const prefix = warmup.filter(b => b.time < oldestReal);
      loaded = [...prefix, ...loaded].slice(-160);
    } else {
      loaded = warmup;
      source = 'anchored_seed';
    }
  }

  // Ensure the newest bar reflects the freshest live bid price
  if (spec?.bid && spec.bid > 0 && loaded.length > 0) {
    const last = loaded[loaded.length - 1];
    last.close = parseFloat(spec.bid.toFixed(digits));
    last.high = Math.max(last.high, last.close);
    last.low = Math.min(last.low, last.close);
  }

  candleHistoryCache.set(key, { candles: loaded, loadedAt: Date.now(), source });
  return { candles: loaded, source };
}

export function getPreloadedCandles(
  symbol: string,
  timeframe: BacktestTimeframe
): { candles: OHLCCandle[]; source: 'broker' | 'market_feed' | 'anchored_seed' } | null {
  const entry = candleHistoryCache.get(cacheKey(symbol, timeframe));
  if (!entry) return null;
  return { candles: entry.candles, source: entry.source };
}

interface PublicFeedQuote {
  bid: number;
  ask: number;
  time: string;
}

async function fetchWithTimeout(url: string, timeoutMs = 6000): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches genuine live market bid/ask quotes from public HTTPS feeds (Kraken Ticker + Gold API + FX fallback).
 * Returns ONLY real prices received over the network — never fabricates quotes for unavailable symbols.
 */
async function fetchPublicMarketQuotes(): Promise<Map<string, PublicFeedQuote>> {
  const result = new Map<string, PublicFeedQuote>();
  const nowIso = new Date().toISOString();

  const [krakenData, goldData, fxData] = await Promise.all([
    fetchWithTimeout(
      'https://api.kraken.com/0/public/Ticker?pair=XXBTZUSD,ZEURZUSD,ZGBPZUSD,ZUSDZJPY,PAXGUSD',
      6500
    ),
    fetchWithTimeout('https://api.gold-api.com/price/XAU', 5500),
    fetchWithTimeout('https://open.er-api.com/v6/latest/USD', 5500),
  ]);

  if (krakenData?.result && typeof krakenData.result === 'object') {
    for (const def of CANONICAL_SYMBOLS) {
      if (!def.krakenResultKey) continue;
      const entry = krakenData.result[def.krakenResultKey];
      if (!entry) continue;
      const ask = Number(entry?.a?.[0]);
      const bid = Number(entry?.b?.[0]);
      if (Number.isFinite(bid) && Number.isFinite(ask) && bid > 0 && ask > 0) {
        result.set(def.symbol, {
          bid: Number(bid.toFixed(def.digits)),
          ask: Number(Math.max(ask, bid).toFixed(def.digits)),
          time: nowIso,
        });
      }
    }
  }

  // Prefer spot Gold price from Gold API if available (with realistic market spread)
  const goldPrice = Number(goldData?.price);
  if (Number.isFinite(goldPrice) && goldPrice > 500) {
    const existingGold = result.get('XAUUSD');
    const spreadDollar = existingGold && existingGold.ask > existingGold.bid
      ? Math.min(Math.max(existingGold.ask - existingGold.bid, 0.12), 0.65)
      : 0.22;
    result.set('XAUUSD', {
      bid: Number(goldPrice.toFixed(2)),
      ask: Number((goldPrice + spreadDollar).toFixed(2)),
      time: typeof goldData?.updatedAt === 'string' ? goldData.updatedAt : nowIso,
    });
  }

  // Fallback FX quotes from ExchangeRate API if Kraken didn't populate them
  if (fxData?.rates && typeof fxData.rates === 'object') {
    const eurRate = Number(fxData.rates.EUR);
    const gbpRate = Number(fxData.rates.GBP);
    const jpyRate = Number(fxData.rates.JPY);

    if (!result.has('EURUSD') && Number.isFinite(eurRate) && eurRate > 0) {
      const mid = 1 / eurRate;
      result.set('EURUSD', {
        bid: Number(mid.toFixed(5)),
        ask: Number((mid + 0.0001).toFixed(5)),
        time: nowIso,
      });
    }
    if (!result.has('GBPUSD') && Number.isFinite(gbpRate) && gbpRate > 0) {
      const mid = 1 / gbpRate;
      result.set('GBPUSD', {
        bid: Number(mid.toFixed(5)),
        ask: Number((mid + 0.00012).toFixed(5)),
        time: nowIso,
      });
    }
    if (!result.has('USDJPY') && Number.isFinite(jpyRate) && jpyRate > 0) {
      result.set('USDJPY', {
        bid: Number(jpyRate.toFixed(3)),
        ask: Number((jpyRate + 0.014).toFixed(3)),
        time: nowIso,
      });
    }
  }

  return result;
}

/**
 * Fetches real historical OHLC candles from Kraken public REST for supported market pairs.
 */
export async function fetchPublicMarketCandles(
  symbol: string,
  timeframe: 'M1' | 'M5' | 'M15' | 'H1',
  sinceEpochSec?: number
): Promise<OHLCCandle[]> {
  const def = getCanonicalSymbolDef(symbol);
  if (!def?.krakenPair || !def.krakenResultKey) return [];

  const intervalMap: Record<'M1' | 'M5' | 'M15' | 'H1', number> = {
    M1: 1,
    M5: 5,
    M15: 15,
    H1: 60,
  };
  const interval = intervalMap[timeframe] || 15;
  const params = new URLSearchParams({
    pair: def.krakenPair,
    interval: String(interval),
  });
  if (sinceEpochSec && Number.isFinite(sinceEpochSec)) {
    params.set('since', String(Math.floor(sinceEpochSec)));
  }

  const data = await fetchWithTimeout(
    `https://api.kraken.com/0/public/OHLC?${params.toString()}`,
    8000
  );
  if (!data?.result) return [];

  const rawBars = data.result[def.krakenResultKey] || Object.values(data.result).find(v => Array.isArray(v));
  if (!Array.isArray(rawBars)) return [];

  const candles: OHLCCandle[] = [];
  for (const row of rawBars) {
    if (!Array.isArray(row) || row.length < 5) continue;
    const t = Number(row[0]) * 1000;
    const o = Number(row[1]);
    const h = Number(row[2]);
    const l = Number(row[3]);
    const c = Number(row[4]);
    const v = Number(row[6] ?? 0);
    if (Number.isFinite(t) && Number.isFinite(o) && Number.isFinite(h) && Number.isFinite(l) && Number.isFinite(c)) {
      candles.push({ time: t, open: o, high: h, low: l, close: c, volume: Number.isFinite(v) ? v : 0 });
    }
  }
  return candles.sort((a, b) => a.time - b.time);
}

/**
 * Synchronizes all canonical + custom broker symbols against the active TickerAll broker session
 * (when online) and live public market data feeds.
 */
export async function syncSymbolsCatalog(
  config: BrokerApiConfig,
  apiKey: string,
  activeAccount: MT5Account | null
): Promise<{
  symbols: MarketSymbol[];
  syncedCount: number;
  notSyncedCount: number;
  source: 'tickerall' | 'market_feed' | 'mixed';
  syncedAt: string;
}> {
  initDefaultSymbols();
  const syncedAt = new Date().toISOString();

  // Map normalized symbol -> broker native symbol spec (if connected broker returns a catalog)
  const brokerCatalogByNorm = new Map<string, BrokerSymbolSpec>();
  const brokerCatalogByExact = new Map<string, BrokerSymbolSpec>();
  let brokerQuotes = new Map<string, BrokerQuoteTick>();
  let hasBrokerCatalog = false;

  const hasLiveBroker = Boolean(
    activeAccount &&
      activeAccount.terminalOnline &&
      activeAccount.brokerVerified &&
      activeAccount.externalAccountId &&
      apiKey
  );

  if (hasLiveBroker && activeAccount) {
    const symRes = await fetchSymbolsFromProvider(config, apiKey, activeAccount);
    if (symRes.ok && symRes.symbols.length > 0) {
      hasBrokerCatalog = true;
      for (const spec of symRes.symbols) {
        brokerCatalogByExact.set(spec.symbol.toUpperCase(), spec);
        const norm = normalizeBrokerSymbolName(spec.symbol);
        if (!brokerCatalogByNorm.has(norm.toUpperCase())) {
          brokerCatalogByNorm.set(norm.toUpperCase(), spec);
        }
      }
    }

    // Build list of broker-native symbols to request live quotes for
    const quoteTargets = new Set<string>();
    for (const symKey of [...syncedSymbolsMap.keys(), ...customSymbolNames]) {
      const exactSpec = brokerCatalogByExact.get(symKey.toUpperCase());
      const normSpec = brokerCatalogByNorm.get(normalizeBrokerSymbolName(symKey).toUpperCase());
      quoteTargets.add(exactSpec?.symbol || normSpec?.symbol || symKey);
    }

    const qRes = await fetchQuotesFromProvider(config, apiKey, activeAccount, Array.from(quoteTargets));
    if (qRes.ok) {
      brokerQuotes = qRes.quotes;
    }
  }

  // Always fetch real public market feed quotes so live pairs show genuine prices even before broker login
  const publicQuotes = await fetchPublicMarketQuotes();

  const allSymbolKeys = new Set<string>([
    ...CANONICAL_SYMBOLS.map(s => s.symbol),
    ...customSymbolNames,
  ]);

  let brokerHitCount = 0;
  let publicHitCount = 0;

  for (const symKey of allSymbolKeys) {
    const normalized = normalizeBrokerSymbolName(symKey);
    const def = getCanonicalSymbolDef(normalized);
    const existing = syncedSymbolsMap.get(symKey);

    const brokerSpec =
      brokerCatalogByExact.get(symKey.toUpperCase()) ||
      brokerCatalogByNorm.get(normalized.toUpperCase());

    const mappedBrokerSymbol = brokerSpec?.symbol || symKey;
    const digits = brokerSpec?.digits ?? def?.digits ?? existing?.digits ?? 5;
    const pointSize =
      brokerSpec?.pointSize ??
      def?.pointSize ??
      existing?.pointSize ??
      Number(Math.pow(10, -digits).toFixed(digits));

    // Check broker quote first (exact or mapped)
    const brokerQuote =
      brokerQuotes.get(mappedBrokerSymbol) ||
      brokerQuotes.get(symKey) ||
      Array.from(brokerQuotes.values()).find(
        q => normalizeBrokerSymbolName(q.symbol).toUpperCase() === normalized.toUpperCase()
      );

    if (brokerQuote && brokerQuote.bid > 0 && brokerQuote.ask > 0) {
      const spreadPts =
        brokerQuote.spreadPoints !== undefined
          ? Math.max(0, Math.round(brokerQuote.spreadPoints))
          : Math.max(0, Math.round((brokerQuote.ask - brokerQuote.bid) / pointSize));

      recordTickIntoCandles(symKey, brokerQuote.bid, Date.parse(brokerQuote.time) || Date.now());
      brokerHitCount += 1;

      syncedSymbolsMap.set(symKey, {
        symbol: symKey,
        normalizedSymbol: normalized,
        brokerSymbol: brokerQuote.symbol,
        displayName: brokerSpec?.description || def?.displayName || existing?.displayName || `${symKey} (Broker)`,
        category: def?.category || existing?.category || 'Forex',
        digits,
        pointSize,
        minLot: brokerSpec?.minLot ?? def?.minLot ?? 0.01,
        maxLot: brokerSpec?.maxLot ?? def?.maxLot ?? 100,
        lotStep: brokerSpec?.lotStep ?? def?.lotStep ?? 0.01,
        bid: Number(brokerQuote.bid.toFixed(digits)),
        ask: Number(brokerQuote.ask.toFixed(digits)),
        spread: spreadPts,
        enabled: existing?.enabled ?? def?.enabled ?? true,
        fromBroker: true,
        syncStatus: 'synced',
        syncSource: 'tickerall',
        syncReason: `Synced via ${activeAccount?.server || 'TickerAll Broker'} (${brokerQuote.symbol})`,
        lastTickAt: brokerQuote.time,
      });
      continue;
    }

    // If a live broker IS connected AND returned its full symbol catalog, and this symbol does NOT exist on it:
    if (hasLiveBroker && hasBrokerCatalog && !brokerSpec) {
      syncedSymbolsMap.set(symKey, {
        symbol: symKey,
        normalizedSymbol: normalized,
        brokerSymbol: undefined,
        displayName: def?.displayName || existing?.displayName || `${symKey} (Custom)`,
        category: def?.category || existing?.category || 'Forex',
        digits,
        pointSize,
        minLot: def?.minLot ?? 0.01,
        maxLot: def?.maxLot ?? 100,
        lotStep: def?.lotStep ?? 0.01,
        bid: null,
        ask: null,
        spread: null,
        enabled: existing?.enabled ?? def?.enabled ?? true,
        fromBroker: false,
        syncStatus: 'not_synced',
        syncSource: 'none',
        syncReason: `Symbol "${symKey}" not found on connected broker (${activeAccount?.server || 'MT5'}).`,
        lastTickAt: undefined,
      });
      continue;
    }

    // Check public market data feed (matched by normalized canonical symbol, so XAUUSDm -> XAUUSD works seamlessly!)
    const pubQuote = publicQuotes.get(normalized);
    if (pubQuote && pubQuote.bid > 0 && pubQuote.ask > 0) {
      const spreadPts = Math.max(1, Math.round((pubQuote.ask - pubQuote.bid) / pointSize));
      recordTickIntoCandles(symKey, pubQuote.bid, Date.parse(pubQuote.time) || Date.now());
      publicHitCount += 1;

      syncedSymbolsMap.set(symKey, {
        symbol: symKey,
        normalizedSymbol: normalized,
        brokerSymbol: mappedBrokerSymbol,
        displayName: def?.displayName || existing?.displayName || `${symKey} (${normalized})`,
        category: def?.category || existing?.category || 'Forex',
        digits,
        pointSize,
        minLot: def?.minLot ?? 0.01,
        maxLot: def?.maxLot ?? 100,
        lotStep: def?.lotStep ?? 0.01,
        bid: Number(pubQuote.bid.toFixed(digits)),
        ask: Number(pubQuote.ask.toFixed(digits)),
        spread: spreadPts,
        enabled: existing?.enabled ?? def?.enabled ?? true,
        fromBroker: Boolean(brokerSpec),
        syncStatus: 'synced',
        syncSource: 'market_feed',
        syncReason:
          symKey !== normalized
            ? `Mapped ${symKey} → ${normalized} · Live market tick feed active`
            : 'Live market tick feed active',
        lastTickAt: pubQuote.time,
      });
      continue;
    }

    // Genuinely not synced (broker-only synthetic/index without active broker session, or nonexistent symbol)
    const reason = def
      ? def.category === 'Synthetics'
        ? 'Requires connected Deriv MT5 broker session for live synthetic ticks.'
        : def.category === 'Indices'
          ? 'Requires connected MT4/MT5 broker session for live index CFD quotes.'
          : 'Market feed temporarily unreachable. Click Resync Symbols to retry.'
      : `Symbol "${symKey}" is not recognized on the active feed or connected broker.`;

    syncedSymbolsMap.set(symKey, {
      symbol: symKey,
      normalizedSymbol: normalized,
      brokerSymbol: brokerSpec?.symbol,
      displayName: def?.displayName || existing?.displayName || 'Custom Broker Instrument',
      category: def?.category || existing?.category || 'Forex',
      digits,
      pointSize,
      minLot: def?.minLot ?? 0.01,
      maxLot: def?.maxLot ?? 100,
      lotStep: def?.lotStep ?? 0.01,
      bid: null,
      ask: null,
      spread: null,
      enabled: existing?.enabled ?? def?.enabled ?? true,
      fromBroker: false,
      syncStatus: 'not_synced',
      syncSource: 'none',
      syncReason: reason,
      lastTickAt: undefined,
    });
  }

  const symbols = Array.from(syncedSymbolsMap.values());
  const syncedCount = symbols.filter(s => s.syncStatus === 'synced').length;
  const notSyncedCount = symbols.length - syncedCount;
  const source: 'tickerall' | 'market_feed' | 'mixed' =
    brokerHitCount > 0 && publicHitCount > 0
      ? 'mixed'
      : brokerHitCount > 0
        ? 'tickerall'
        : 'market_feed';

  return { symbols, syncedCount, notSyncedCount, source, syncedAt };
}

export function registerCustomSymbolName(rawSymbol: string): string {
  const clean = String(rawSymbol || '').trim();
  if (!clean) return '';
  customSymbolNames.add(clean);
  return clean;
}

export function getSyncedSymbolsSnapshot(): MarketSymbol[] {
  initDefaultSymbols();
  return Array.from(syncedSymbolsMap.values());
}

export function getSymbolSpec(symbol: string): MarketSymbol | undefined {
  initDefaultSymbols();
  return (
    syncedSymbolsMap.get(symbol) ||
    syncedSymbolsMap.get(normalizeBrokerSymbolName(symbol))
  );
}
