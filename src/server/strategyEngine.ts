import type {
  BacktestEquityPoint,
  BacktestRequest,
  BacktestResult,
  BacktestTimeframe,
  BacktestTrade,
  BrokerApiConfig,
  MarketSymbol,
  MT5Account,
  OHLCCandle,
  Position,
  RiskManagementSettings,
  RobotId,
  RobotSettings,
  StrategyEvaluation,
  TradingRobot,
} from '../types/index.ts';
import { fetchCandlesFromProvider } from './brokerApiEngine.ts';
import {
  fetchPublicMarketCandles,
  getCanonicalSymbolDef,
  getContractSizeForSymbol,
  getReferencePriceForSymbol,
  getSymbolSpec,
  normalizeBrokerSymbolName,
} from './symbolSyncManager.ts';

// ==================== TECHNICAL INDICATORS ====================

export function computeEMA(values: number[], period: number): number[] {
  const p = Math.max(2, Math.round(period));
  const out: number[] = new Array(values.length).fill(NaN);
  if (values.length < p) return out;

  let sum = 0;
  for (let i = 0; i < p; i++) sum += values[i];
  let ema = sum / p;
  out[p - 1] = ema;

  const k = 2 / (p + 1);
  for (let i = p; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

export function computeRSI(values: number[], period = 14): number[] {
  const p = Math.max(2, Math.round(period));
  const out: number[] = new Array(values.length).fill(NaN);
  if (values.length <= p) return out;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= p; i++) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum += Math.abs(diff);
  }
  let avgGain = gainSum / p;
  let avgLoss = lossSum / p;
  out[p] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = p + 1; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (p - 1) + gain) / p;
    avgLoss = (avgLoss * (p - 1) + loss) / p;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export function computeATR(candles: OHLCCandle[], period = 14): number[] {
  const p = Math.max(2, Math.round(period));
  const out: number[] = new Array(candles.length).fill(NaN);
  if (candles.length <= p) return out;

  const tr: number[] = new Array(candles.length).fill(0);
  tr[0] = candles[0].high - candles[0].low;
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prevClose = candles[i - 1].close;
    tr[i] = Math.max(c.high - c.low, Math.abs(c.high - prevClose), Math.abs(c.low - prevClose));
  }

  let sum = 0;
  for (let i = 1; i <= p; i++) sum += tr[i];
  let atr = sum / p;
  out[p] = atr;

  for (let i = p + 1; i < candles.length; i++) {
    atr = (atr * (p - 1) + tr[i]) / p;
    out[i] = atr;
  }
  return out;
}

// ==================== LOT SIZE & SL/TP CALCULATIONS ====================

export function clampLotSize(rawLot: number, minLot = 0.01, maxLot = 100, lotStep = 0.01): number {
  const safeMin = Math.max(0.01, minLot || 0.01);
  const safeMax = Math.max(safeMin, Math.min(100, maxLot || 100));
  const safeStep = lotStep > 0 ? lotStep : 0.01;
  const clamped = Math.min(safeMax, Math.max(safeMin, Number.isFinite(rawLot) ? rawLot : safeMin));
  const stepped = Math.round(clamped / safeStep) * safeStep;
  return Number(Math.max(safeMin, Math.min(safeMax, stepped)).toFixed(2));
}

export function getUsdPerPointPerLot(symbol: string, price: number, pointSize: number): number {
  const norm = normalizeBrokerSymbolName(symbol).toUpperCase();
  const contractSize = getContractSizeForSymbol(norm);
  // JPY pairs convert quote currency to USD
  if (norm.endsWith('JPY') && price > 0) {
    return (contractSize * pointSize) / price;
  }
  // USD-quoted Forex (EURUSD, GBPUSD), Gold (XAUUSD), Crypto (BTCUSD), Indices, Synthetics
  return contractSize * pointSize;
}

export function calculatePositionLotSize(
  settings: RobotSettings,
  accountEquity: number,
  symbolSpec: MarketSymbol,
  entryPrice: number
): number {
  if (settings.lotType === 'fixed') {
    return clampLotSize(settings.fixedLot, symbolSpec.minLot, symbolSpec.maxLot, symbolSpec.lotStep);
  }
  const equity = accountEquity > 0 ? accountEquity : 10000;
  const riskPct = Math.min(Math.max(settings.riskPercent || 1.0, 0.1), 10);
  const riskDollars = equity * (riskPct / 100);
  const slPoints = Math.max(10, settings.stopLossPoints || 200);
  const usdPerPointPerLot = Math.max(0.0001, getUsdPerPointPerLot(symbolSpec.symbol, entryPrice, symbolSpec.pointSize));
  const rawLot = riskDollars / (slPoints * usdPerPointPerLot);
  return clampLotSize(rawLot, symbolSpec.minLot, symbolSpec.maxLot, symbolSpec.lotStep);
}

export function getEffectivePointSize(symbolSpec: MarketSymbol, referencePrice: number): number {
  if (symbolSpec.category === 'Crypto' && referencePrice >= 1000 && symbolSpec.pointSize < 1) {
    return 1.0;
  }
  return symbolSpec.pointSize;
}

export function calculateSlTpPrices(
  side: 'BUY' | 'SELL',
  entryPrice: number,
  settings: RobotSettings,
  symbolSpec: MarketSymbol
): { stopLoss: number; takeProfit: number } {
  const pt = getEffectivePointSize(symbolSpec, entryPrice);
  const slDist = Math.max(10, settings.stopLossPoints || 200) * pt;
  const tpDist = Math.max(15, settings.takeProfit1Points || 400) * pt;
  const digits = symbolSpec.digits ?? 2;

  const stopLoss = side === 'BUY' ? entryPrice - slDist : entryPrice + slDist;
  const takeProfit = side === 'BUY' ? entryPrice + tpDist : entryPrice - tpDist;

  return {
    stopLoss: Number(Math.max(symbolSpec.pointSize, stopLoss).toFixed(digits)),
    takeProfit: Number(Math.max(symbolSpec.pointSize, takeProfit).toFixed(digits)),
  };
}

// ==================== STRATEGY 1: CRT (CANDLE RANGE THEORY) ====================

export function evaluateCRTSignal(
  candles: OHLCCandle[],
  index: number,
  settings: RobotSettings,
  symbolSpec: MarketSymbol
): StrategyEvaluation {
  const evaluatedAt = new Date(candles[index]?.time || Date.now()).toISOString();
  const rangeBars = settings.crtTimeframe === '1H' ? 8 : 16;

  if (index < rangeBars + 3) {
    return {
      robotId: 'crt_ai',
      symbol: symbolSpec.symbol,
      action: 'HOLD',
      confidence: 0,
      reason: `Warming up CRT range buffer (${index + 1}/${rangeBars + 3} bars).`,
      metrics: { bars: index + 1 },
      evaluatedAt,
    };
  }

  // Establish anchor range High & Low from prior window (excluding last 2 sweep/displacement candles)
  let rangeHigh = -Infinity;
  let rangeLow = Infinity;
  for (let i = index - rangeBars - 1; i <= index - 2; i++) {
    if (candles[i].high > rangeHigh) rangeHigh = candles[i].high;
    if (candles[i].low < rangeLow) rangeLow = candles[i].low;
  }

  const rangeSpan = rangeHigh - rangeLow;
  const curr = candles[index];
  const prev = candles[index - 1];
  const prev2 = candles[index - 2];

  if (rangeSpan <= symbolSpec.pointSize * 5) {
    return {
      robotId: 'crt_ai',
      symbol: symbolSpec.symbol,
      action: 'HOLD',
      confidence: 0,
      reason: `CRT range too tight (${(rangeSpan / symbolSpec.pointSize).toFixed(0)} pts). Waiting for expansion.`,
      metrics: { rangeHigh, rangeLow },
      evaluatedAt,
    };
  }

  const aggressive = settings.signalSensitivity === 'aggressive';
  const digits = symbolSpec.digits ?? 2;
  const effPt = getEffectivePointSize(symbolSpec, curr.close);

  // Sweep threshold scaled to symbol pointSize
  const pipMultiplier = 10;
  const sweepThreshold = Math.min(
    rangeSpan * (aggressive ? 0.12 : 0.25),
    Math.max(symbolSpec.pointSize * 2, (settings.crtSweepThresholdPips ?? 8) * symbolSpec.pointSize * pipMultiplier * (aggressive ? 0.08 : 0.2))
  );

  // Bullish Liquidity Sweep below rangeLow + Displacement close back inside range -> MARKET BUY
  const sweptLow = Math.min(prev.low, curr.low) < rangeLow - sweepThreshold;
  const closedBackInsideBull = curr.close > rangeLow && curr.close > curr.open;
  const bullBodyRatio = (curr.close - curr.open) / Math.max(curr.high - curr.low, symbolSpec.pointSize);
  const bullDisplacement = bullBodyRatio >= (aggressive ? 0.28 : 0.42) && (aggressive || curr.close > prev.open);
  const bullIFVG = !settings.crtDetectIFVG || aggressive || curr.close > prev2.high || curr.low > prev2.high || curr.close > (rangeLow + rangeSpan * 0.22);

  if (sweptLow && closedBackInsideBull && bullDisplacement && bullIFVG) {
    const { stopLoss, takeProfit } = calculateSlTpPrices('BUY', curr.close, settings, symbolSpec);
    return {
      robotId: 'crt_ai',
      symbol: symbolSpec.symbol,
      action: 'BUY',
      orderType: 'market',
      confidence: 86,
      reason: `CRT Range [${rangeLow.toFixed(digits)}–${rangeHigh.toFixed(digits)}]: Bullish liquidity sweep below ${rangeLow.toFixed(digits)} + displacement close (${curr.close.toFixed(digits)}) -> MARKET BUY SIGNAL.`,
      metrics: {
        rangeHigh: Number(rangeHigh.toFixed(digits)),
        rangeLow: Number(rangeLow.toFixed(digits)),
        sweepLow: Number(Math.min(prev.low, curr.low).toFixed(digits)),
      },
      entryPrice: curr.close,
      stopLoss,
      takeProfit,
      evaluatedAt,
    };
  }

  // Bearish Liquidity Sweep above rangeHigh + Displacement close back inside range -> MARKET SELL
  const sweptHigh = Math.max(prev.high, curr.high) > rangeHigh + sweepThreshold;
  const closedBackInsideBear = curr.close < rangeHigh && curr.close < curr.open;
  const bearBodyRatio = (curr.open - curr.close) / Math.max(curr.high - curr.low, symbolSpec.pointSize);
  const bearDisplacement = bearBodyRatio >= (aggressive ? 0.28 : 0.42) && (aggressive || curr.close < prev.open);
  const bearIFVG = !settings.crtDetectIFVG || aggressive || curr.close < prev2.low || curr.high < prev2.low || curr.close < (rangeHigh - rangeSpan * 0.22);

  if (sweptHigh && closedBackInsideBear && bearDisplacement && bearIFVG) {
    const { stopLoss, takeProfit } = calculateSlTpPrices('SELL', curr.close, settings, symbolSpec);
    return {
      robotId: 'crt_ai',
      symbol: symbolSpec.symbol,
      action: 'SELL',
      orderType: 'market',
      confidence: 86,
      reason: `CRT Range [${rangeLow.toFixed(digits)}–${rangeHigh.toFixed(digits)}]: Bearish liquidity sweep above ${rangeHigh.toFixed(digits)} + displacement close (${curr.close.toFixed(digits)}) -> MARKET SELL SIGNAL.`,
      metrics: {
        rangeHigh: Number(rangeHigh.toFixed(digits)),
        rangeLow: Number(rangeLow.toFixed(digits)),
        sweepHigh: Number(Math.max(prev.high, curr.high).toFixed(digits)),
      },
      entryPrice: curr.close,
      stopLoss,
      takeProfit,
      evaluatedAt,
    };
  }

  // CRT Range Edge Limit Re-entry (BUY_LIMIT at discount / SELL_LIMIT at premium)
  const midRange = (rangeHigh + rangeLow) / 2;
  const minLimitDist = Math.max(effPt * 12, rangeSpan * 0.12);

  if (aggressive && curr.close > rangeLow + minLimitDist && curr.close <= midRange && curr.close >= prev.close) {
    const limitPrice = Number(Math.min(curr.close - effPt * 10, rangeLow + rangeSpan * 0.1).toFixed(digits));
    const { stopLoss, takeProfit } = calculateSlTpPrices('BUY', limitPrice, settings, symbolSpec);
    return {
      robotId: 'crt_ai',
      symbol: symbolSpec.symbol,
      action: 'BUY',
      orderType: 'limit',
      limitPrice,
      confidence: 78,
      reason: `CRT Aggressive Discount Zone: Price ${curr.close.toFixed(digits)} in lower half of [${rangeLow.toFixed(digits)}–${rangeHigh.toFixed(digits)}] -> BUY_LIMIT @ ${limitPrice.toFixed(digits)}.`,
      metrics: {
        rangeHigh: Number(rangeHigh.toFixed(digits)),
        rangeLow: Number(rangeLow.toFixed(digits)),
        limitPrice,
      },
      entryPrice: limitPrice,
      stopLoss,
      takeProfit,
      evaluatedAt,
    };
  }

  if (aggressive && curr.close < rangeHigh - minLimitDist && curr.close > midRange && curr.close <= prev.close) {
    const limitPrice = Number(Math.max(curr.close + effPt * 10, rangeHigh - rangeSpan * 0.1).toFixed(digits));
    const { stopLoss, takeProfit } = calculateSlTpPrices('SELL', limitPrice, settings, symbolSpec);
    return {
      robotId: 'crt_ai',
      symbol: symbolSpec.symbol,
      action: 'SELL',
      orderType: 'limit',
      limitPrice,
      confidence: 78,
      reason: `CRT Aggressive Premium Zone: Price ${curr.close.toFixed(digits)} in upper half of [${rangeLow.toFixed(digits)}–${rangeHigh.toFixed(digits)}] -> SELL_LIMIT @ ${limitPrice.toFixed(digits)}.`,
      metrics: {
        rangeHigh: Number(rangeHigh.toFixed(digits)),
        rangeLow: Number(rangeLow.toFixed(digits)),
        limitPrice,
      },
      entryPrice: limitPrice,
      stopLoss,
      takeProfit,
      evaluatedAt,
    };
  }

  return {
    robotId: 'crt_ai',
    symbol: symbolSpec.symbol,
    action: 'HOLD',
    confidence: 0,
    reason: `CRT [${settings.signalSensitivity || 'normal'}]: Price ${curr.close.toFixed(digits)} inside range [${rangeLow.toFixed(digits)}–${rangeHigh.toFixed(digits)}], no sweep & displacement yet.`,
    metrics: {
      rangeHigh: Number(rangeHigh.toFixed(digits)),
      rangeLow: Number(rangeLow.toFixed(digits)),
      price: Number(curr.close.toFixed(digits)),
    },
    evaluatedAt,
  };
}

// ==================== STRATEGY 2: SPECTRE STRADDLE ====================

function isWithinTradingSession(timestampMs: number, filter?: RobotSettings['tradingSessionFilter']): boolean {
  if (!filter || filter === 'all') return true;
  const hourUtc = new Date(timestampMs).getUTCHours();
  if (filter === 'asian') return hourUtc >= 0 && hourUtc < 9;
  if (filter === 'london') return hourUtc >= 7 && hourUtc < 16;
  if (filter === 'new_york') return hourUtc >= 12 && hourUtc < 21;
  return true;
}

export function evaluateStraddleSignal(
  candles: OHLCCandle[],
  index: number,
  atrSeries: number[],
  settings: RobotSettings,
  symbolSpec: MarketSymbol
): StrategyEvaluation {
  const evaluatedAt = new Date(candles[index]?.time || Date.now()).toISOString();
  const boxBars = 10;

  if (index < boxBars + 15 || !Number.isFinite(atrSeries[index])) {
    return {
      robotId: 'straddle_ai',
      symbol: symbolSpec.symbol,
      action: 'HOLD',
      confidence: 0,
      reason: `Building consolidation box & ATR baseline (${index + 1}/${boxBars + 15} bars).`,
      metrics: { bars: index + 1 },
      evaluatedAt,
    };
  }

  const curr = candles[index];
  const prev = candles[index - 1];

  if (!isWithinTradingSession(curr.time, settings.tradingSessionFilter)) {
    return {
      robotId: 'straddle_ai',
      symbol: symbolSpec.symbol,
      action: 'HOLD',
      confidence: 0,
      reason: `Outside configured ${settings.tradingSessionFilter} session window.`,
      metrics: { session: settings.tradingSessionFilter || 'all' },
      evaluatedAt,
    };
  }

  // Check consolidation box over [index - boxBars .. index - 1]
  let boxHigh = -Infinity;
  let boxLow = Infinity;
  let boxAvgRange = 0;
  for (let i = index - boxBars; i < index; i++) {
    if (candles[i].high > boxHigh) boxHigh = candles[i].high;
    if (candles[i].low < boxLow) boxLow = candles[i].low;
    boxAvgRange += candles[i].high - candles[i].low;
  }
  boxAvgRange /= boxBars;
  const atr = atrSeries[index];

  // Dynamic straddle offset: respect pendingOrderDistancePoints capped sensibly against ATR
  const aggressive = settings.signalSensitivity === 'aggressive';
  const digits = symbolSpec.digits ?? 2;
  const effPt = getEffectivePointSize(symbolSpec, curr.close);
  const configuredOffset = Math.max(10, settings.pendingOrderDistancePoints ?? 120) * effPt;
  const dynamicBuffer = Math.min(configuredOffset, atr * 0.55);
  const upperTrigger = boxHigh + dynamicBuffer * 0.25;
  const lowerTrigger = boxLow - dynamicBuffer * 0.25;

  // Detect compression (box is calm relative to ATR) followed by decisive breakout expansion
  const isCompressed = boxHigh - boxLow <= atr * (aggressive ? 6.5 : 4.2);
  const currRange = curr.high - curr.low;
  const hasExpansion = currRange >= boxAvgRange * (aggressive ? 0.85 : 1.15);
  const mode = settings.straddleMode || 'rejection_confirmed';

  // Upper breakout (MARKET BUY)
  const brokeAbove = curr.close > upperTrigger && curr.close > curr.open;
  const bullRejectionConfirmed =
    mode === 'traditional_breakout' ||
    aggressive ||
    (curr.low <= boxHigh + dynamicBuffer * 0.4 && (curr.close - curr.open) > (curr.high - curr.close) * 0.9) ||
    prev.low < boxHigh;

  if (isCompressed && hasExpansion && brokeAbove && bullRejectionConfirmed) {
    const { stopLoss, takeProfit } = calculateSlTpPrices('BUY', curr.close, settings, symbolSpec);
    return {
      robotId: 'straddle_ai',
      symbol: symbolSpec.symbol,
      action: 'BUY',
      orderType: 'market',
      confidence: 84,
      reason: `Straddle BUY breakout above box ${boxHigh.toFixed(digits)} (${mode === 'rejection_confirmed' ? 'rejection-confirmed' : 'traditional'}, expansion ${(currRange / Math.max(boxAvgRange, symbolSpec.pointSize)).toFixed(2)}x) -> MARKET BUY SIGNAL.`,
      metrics: {
        boxHigh: Number(boxHigh.toFixed(digits)),
        boxLow: Number(boxLow.toFixed(digits)),
        atr: Number(atr.toFixed(digits)),
      },
      entryPrice: curr.close,
      stopLoss,
      takeProfit,
      evaluatedAt,
    };
  }

  // Lower breakout (MARKET SELL)
  const brokeBelow = curr.close < lowerTrigger && curr.close < curr.open;
  const bearRejectionConfirmed =
    mode === 'traditional_breakout' ||
    aggressive ||
    (curr.high >= boxLow - dynamicBuffer * 0.4 && (curr.open - curr.close) > (curr.close - curr.low) * 0.9) ||
    prev.high > boxLow;

  if (isCompressed && hasExpansion && brokeBelow && bearRejectionConfirmed) {
    const { stopLoss, takeProfit } = calculateSlTpPrices('SELL', curr.close, settings, symbolSpec);
    return {
      robotId: 'straddle_ai',
      symbol: symbolSpec.symbol,
      action: 'SELL',
      orderType: 'market',
      confidence: 84,
      reason: `Straddle SELL breakout below box ${boxLow.toFixed(digits)} (${mode === 'rejection_confirmed' ? 'rejection-confirmed' : 'traditional'}, expansion ${(currRange / Math.max(boxAvgRange, symbolSpec.pointSize)).toFixed(2)}x) -> MARKET SELL SIGNAL.`,
      metrics: {
        boxHigh: Number(boxHigh.toFixed(digits)),
        boxLow: Number(boxLow.toFixed(digits)),
        atr: Number(atr.toFixed(digits)),
      },
      entryPrice: curr.close,
      stopLoss,
      takeProfit,
      evaluatedAt,
    };
  }

  // Traditional Straddle OR Aggressive Coiled Box: place paired pending BUY_STOP + SELL_STOP orders!
  if ((mode === 'traditional_breakout' || aggressive) && isCompressed && curr.close > boxLow && curr.close < boxHigh) {
    const minStopDist = Math.max(effPt * 15, dynamicBuffer);
    const buyStopPrice = Number(Math.max(boxHigh + effPt * 5, curr.close + minStopDist).toFixed(digits));
    const sellStopPrice = Number(Math.max(effPt * 5, Math.min(boxLow - effPt * 5, curr.close - minStopDist)).toFixed(digits));
    const buySlTp = calculateSlTpPrices('BUY', buyStopPrice, settings, symbolSpec);
    const sellSlTp = calculateSlTpPrices('SELL', sellStopPrice, settings, symbolSpec);

    return {
      robotId: 'straddle_ai',
      symbol: symbolSpec.symbol,
      action: 'BUY',
      orderType: 'stop',
      limitPrice: buyStopPrice,
      secondaryOrder: {
        side: 'SELL',
        orderType: 'stop',
        price: sellStopPrice,
        stopLoss: sellSlTp.stopLoss,
        takeProfit: sellSlTp.takeProfit,
      },
      confidence: 80,
      reason: `Straddle Coiled Box [${boxLow.toFixed(digits)}–${boxHigh.toFixed(digits)}], ATR ${atr.toFixed(digits)} -> PENDING BUY_STOP @ ${buyStopPrice.toFixed(digits)} & SELL_STOP @ ${sellStopPrice.toFixed(digits)}.`,
      metrics: {
        boxHigh: Number(boxHigh.toFixed(digits)),
        boxLow: Number(boxLow.toFixed(digits)),
        buyStop: buyStopPrice,
        sellStop: sellStopPrice,
        atr: Number(atr.toFixed(digits)),
      },
      entryPrice: buyStopPrice,
      stopLoss: buySlTp.stopLoss,
      takeProfit: buySlTp.takeProfit,
      evaluatedAt,
    };
  }

  return {
    robotId: 'straddle_ai',
    symbol: symbolSpec.symbol,
    action: 'HOLD',
    confidence: 0,
    reason: `Straddle [${settings.signalSensitivity || 'normal'}]: Price ${curr.close.toFixed(digits)} inside [${lowerTrigger.toFixed(digits)}–${upperTrigger.toFixed(digits)}], ATR ${atr.toFixed(digits)}. Awaiting breakout.`,
    metrics: {
      upperTrigger: Number(upperTrigger.toFixed(digits)),
      lowerTrigger: Number(lowerTrigger.toFixed(digits)),
      atr: Number(atr.toFixed(digits)),
    },
    evaluatedAt,
  };
}

// ==================== STRATEGY 3: EMA TREND SCALPER ====================

export function evaluateEMAScalperSignal(
  candles: OHLCCandle[],
  index: number,
  emaFast: number[],
  emaMed: number[],
  emaSlow: number[],
  rsi: number[],
  atr: number[],
  settings: RobotSettings,
  symbolSpec: MarketSymbol
): StrategyEvaluation {
  const evaluatedAt = new Date(candles[index]?.time || Date.now()).toISOString();
  const slowPeriod = settings.emaSlow || 50;

  if (
    index < slowPeriod + 2 ||
    !Number.isFinite(emaFast[index]) ||
    !Number.isFinite(emaMed[index]) ||
    !Number.isFinite(emaSlow[index]) ||
    !Number.isFinite(rsi[index])
  ) {
    return {
      robotId: 'ema_ai',
      symbol: symbolSpec.symbol,
      action: 'HOLD',
      confidence: 0,
      reason: `Warming up EMA ${settings.emaFast || 9}/${settings.emaMedium || 21}/${slowPeriod} & RSI indicators (${index + 1}/${slowPeriod + 2}).`,
      metrics: { bars: index + 1 },
      evaluatedAt,
    };
  }

  const curr = candles[index];
  const prev = candles[index - 1];
  const fNow = emaFast[index];
  const fPrev = emaFast[index - 1];
  const mNow = emaMed[index];
  const mPrev = emaMed[index - 1];
  const sNow = emaSlow[index];
  const sPrev = emaSlow[index - 1];
  const rsiNow = rsi[index];
  const rsiThreshold = Math.min(Math.max(settings.rsiThreshold || 52, 45), 65);
  const atrNow = atr[index];

  const aggressive = settings.signalSensitivity === 'aggressive';
  const digits = symbolSpec.digits ?? 2;
  const fastP = settings.emaFast || 9;
  const medP = settings.emaMedium || 21;

  // Optional ATR volatility filter: skip dead flat candles in Normal mode
  if (!aggressive && settings.atrFilterEnabled && Number.isFinite(atrNow) && curr.high - curr.low < atrNow * 0.3) {
    return {
      robotId: 'ema_ai',
      symbol: symbolSpec.symbol,
      action: 'HOLD',
      confidence: 0,
      reason: `Skipped: Low volatility candle below ATR filter (EMA${fastP}=${fNow.toFixed(digits)}, EMA${medP}=${mNow.toFixed(digits)}, RSI=${rsiNow.toFixed(1)}).`,
      metrics: {
        emaFast: Number(fNow.toFixed(digits)),
        emaMed: Number(mNow.toFixed(digits)),
        emaSlow: Number(sNow.toFixed(digits)),
        rsi: Number(rsiNow.toFixed(1)),
      },
      evaluatedAt,
    };
  }

  const htfBull = !settings.htfTrendFilter || aggressive || sNow >= sPrev;
  const htfBear = !settings.htfTrendFilter || aggressive || sNow <= sPrev;

  // Bullish Crossover, Pullback bounce, or Aggressive Trend Alignment
  const bullCross = fPrev <= mPrev && fNow > mNow && (aggressive || curr.close > sNow);
  const bullPullback =
    fNow > mNow &&
    mNow > sNow &&
    prev.low <= fPrev &&
    curr.close > fNow &&
    curr.close > curr.open &&
    curr.close > prev.high;
  const bullAggressiveScalp = aggressive && fNow > mNow && curr.close >= fNow && rsiNow >= 46 && rsiNow <= 92;

  if ((bullCross || bullPullback || bullAggressiveScalp) && htfBull && (aggressive || (rsiNow >= rsiThreshold && rsiNow <= 76))) {
    const { stopLoss, takeProfit } = calculateSlTpPrices('BUY', curr.close, settings, symbolSpec);
    const triggerKind = bullCross ? 'bullish crossover' : bullPullback ? 'trend pullback bounce' : 'aggressive trend scalp';
    return {
      robotId: 'ema_ai',
      symbol: symbolSpec.symbol,
      action: 'BUY',
      orderType: 'market',
      confidence: bullCross ? 88 : bullPullback ? 82 : 76,
      reason: `EMA${fastP} (${fNow.toFixed(digits)}) > EMA${medP} (${mNow.toFixed(digits)}) [${triggerKind}], RSI ${rsiNow.toFixed(1)} -> BUY SIGNAL.`,
      metrics: {
        emaFast: Number(fNow.toFixed(digits)),
        emaMed: Number(mNow.toFixed(digits)),
        emaSlow: Number(sNow.toFixed(digits)),
        rsi: Number(rsiNow.toFixed(1)),
      },
      entryPrice: curr.close,
      stopLoss,
      takeProfit,
      evaluatedAt,
    };
  }

  // Bearish Crossover, Pullback rejection, or Aggressive Trend Alignment
  const bearCross = fPrev >= mPrev && fNow < mNow && (aggressive || curr.close < sNow);
  const bearPullback =
    fNow < mNow &&
    mNow < sNow &&
    prev.high >= fPrev &&
    curr.close < fNow &&
    curr.close < curr.open &&
    curr.close < prev.low;
  const bearAggressiveScalp = aggressive && fNow < mNow && curr.close <= fNow && rsiNow <= 54 && rsiNow >= 8;

  if ((bearCross || bearPullback || bearAggressiveScalp) && htfBear && (aggressive || (rsiNow <= 100 - rsiThreshold && rsiNow >= 24))) {
    const { stopLoss, takeProfit } = calculateSlTpPrices('SELL', curr.close, settings, symbolSpec);
    const triggerKind = bearCross ? 'bearish crossover' : bearPullback ? 'trend pullback rejection' : 'aggressive trend scalp';
    return {
      robotId: 'ema_ai',
      symbol: symbolSpec.symbol,
      action: 'SELL',
      orderType: 'market',
      confidence: bearCross ? 88 : bearPullback ? 82 : 76,
      reason: `EMA${fastP} (${fNow.toFixed(digits)}) < EMA${medP} (${mNow.toFixed(digits)}) [${triggerKind}], RSI ${rsiNow.toFixed(1)} -> SELL SIGNAL.`,
      metrics: {
        emaFast: Number(fNow.toFixed(digits)),
        emaMed: Number(mNow.toFixed(digits)),
        emaSlow: Number(sNow.toFixed(digits)),
        rsi: Number(rsiNow.toFixed(1)),
      },
      entryPrice: curr.close,
      stopLoss,
      takeProfit,
      evaluatedAt,
    };
  }

  return {
    robotId: 'ema_ai',
    symbol: symbolSpec.symbol,
    action: 'HOLD',
    confidence: 0,
    reason: `EMA${fastP} (${fNow.toFixed(digits)}) ${fNow >= mNow ? '>' : '<'} EMA${medP} (${mNow.toFixed(digits)}), EMA${slowPeriod} (${sNow.toFixed(digits)}), RSI ${rsiNow.toFixed(1)} — waiting for ${aggressive ? 'candle alignment' : 'crossover/pullback'}.`,
    metrics: {
      emaFast: Number(fNow.toFixed(digits)),
      emaMed: Number(mNow.toFixed(digits)),
      emaSlow: Number(sNow.toFixed(digits)),
      rsi: Number(rsiNow.toFixed(1)),
    },
    evaluatedAt,
  };
}

// ==================== RISK MANAGEMENT GATEKEEPER ====================

export interface RiskCheckResult {
  allowed: boolean;
  reason: string;
}

export function evaluateRiskChecks(params: {
  robot: TradingRobot;
  side: 'BUY' | 'SELL';
  symbolSpec: MarketSymbol;
  account: MT5Account;
  openPositions: Position[];
  pendingOrders?: import('../types/index.ts').PendingOrder[];
  riskSettings: RiskManagementSettings;
}): RiskCheckResult {
  const { robot, side, symbolSpec, account, openPositions, pendingOrders = [], riskSettings } = params;
  const s = robot.settings;

  // 1. Circuit breaker / daily loss limit
  if (riskSettings.circuitBreakerActive || riskSettings.isDailyLimitBreached) {
    return { allowed: false, reason: 'Risk Gate: Daily loss circuit breaker is active.' };
  }
  if (riskSettings.maxDailyLossAmount > 0 && riskSettings.todayLoss >= riskSettings.maxDailyLossAmount) {
    return {
      allowed: false,
      reason: `Risk Gate: Max daily loss reached ($${riskSettings.todayLoss.toFixed(2)} / $${riskSettings.maxDailyLossAmount}).`,
    };
  }
  if (
    account.balance > 0 &&
    riskSettings.maxDailyDrawdownPercent > 0 &&
    (riskSettings.todayLoss / account.balance) * 100 >= riskSettings.maxDailyDrawdownPercent
  ) {
    return {
      allowed: false,
      reason: `Risk Gate: Max daily drawdown % (${riskSettings.maxDailyDrawdownPercent}%) reached.`,
    };
  }

  // 2. Daily trade cap & consecutive losses
  if (riskSettings.maxDailyTrades > 0 && riskSettings.todayTrades >= riskSettings.maxDailyTrades) {
    return {
      allowed: false,
      reason: `Risk Gate: Max daily trades reached (${riskSettings.todayTrades}/${riskSettings.maxDailyTrades}).`,
    };
  }
  if (riskSettings.maxConsecutiveLosses > 0 && riskSettings.consecutiveLosses >= riskSettings.maxConsecutiveLosses) {
    return {
      allowed: false,
      reason: `Risk Gate: Max consecutive losses reached (${riskSettings.consecutiveLosses}/${riskSettings.maxConsecutiveLosses}).`,
    };
  }

  // 3. Trade direction filter
  if (s.tradeDirection === 'buy_only' && side === 'SELL') {
    return { allowed: false, reason: 'Risk Gate: Robot configured for BUY ONLY.' };
  }
  if (s.tradeDirection === 'sell_only' && side === 'BUY') {
    return { allowed: false, reason: 'Risk Gate: Robot configured for SELL ONLY.' };
  }

  // 4. Max open trades (active positions + resting pending orders) for this robot
  const robotPositions = openPositions.filter(p => p.robotId === robot.id);
  const robotPending = pendingOrders.filter(o => o.robotId === robot.id);
  const totalExposureCount = robotPositions.length + robotPending.length;
  if (totalExposureCount >= Math.max(1, s.maxOpenTrades)) {
    return {
      allowed: false,
      reason: `Risk Gate: Max open trades (${s.maxOpenTrades}) reached for ${robot.displayName} (${robotPositions.length} open + ${robotPending.length} pending).`,
    };
  }

  // 5. Avoid stacking duplicate exposure on same symbol for same robot
  const normSym = normalizeBrokerSymbolName(symbolSpec.symbol);
  const hasSameSymbolPos = robotPositions.some(p => normalizeBrokerSymbolName(p.symbol) === normSym);
  const hasSameSymbolPending = robotPending.some(o => normalizeBrokerSymbolName(o.symbol) === normSym);
  if (hasSameSymbolPos || hasSameSymbolPending) {
    return {
      allowed: false,
      reason: `Risk Gate: ${robot.displayName} already holds an active ${hasSameSymbolPos ? 'position' : 'pending order'} on ${symbolSpec.symbol}.`,
    };
  }

  // 6. Spread filter (if configured & live spread available)
  if (s.maxSpreadPoints && s.maxSpreadPoints > 0 && symbolSpec.spread !== null && symbolSpec.spread > s.maxSpreadPoints) {
    return {
      allowed: false,
      reason: `Risk Gate: Live spread ${symbolSpec.spread} pts exceeds max allowed (${s.maxSpreadPoints} pts) on ${symbolSpec.symbol}.`,
    };
  }

  return { allowed: true, reason: 'All risk checks passed.' };
}

/**
 * Evaluates Break-Even and Trailing Stop adjustments for an active open position.
 * Returns updated SL if a protective move should be sent to the broker.
 */
export function evaluatePositionProtection(
  pos: Position,
  robot: TradingRobot,
  symbolSpec: MarketSymbol
): { newSl?: number; reason?: string } {
  const s = robot.settings;
  const pt = getEffectivePointSize(symbolSpec, pos.openPrice || pos.currentPrice);
  const digits = symbolSpec.digits;
  if (!pos.currentPrice || !pos.openPrice || pt <= 0) return {};

  const profitPoints =
    pos.type === 'BUY'
      ? (pos.currentPrice - pos.openPrice) / pt
      : (pos.openPrice - pos.currentPrice) / pt;

  if (profitPoints <= 0) return {};

  let candidateSl: number | null = null;
  let reason = '';

  // 1. Break-even trigger
  if (s.breakEvenTriggerPoints > 0 && profitPoints >= s.breakEvenTriggerPoints) {
    const beBuffer = pt * 5;
    const beSl = pos.type === 'BUY' ? pos.openPrice + beBuffer : pos.openPrice - beBuffer;
    const isImprovement =
      pos.type === 'BUY'
        ? pos.sl === 0 || beSl > pos.sl + pt
        : pos.sl === 0 || beSl < pos.sl - pt;
    if (isImprovement) {
      candidateSl = beSl;
      reason = `Break-Even triggered (+${Math.round(profitPoints)} pts >= ${s.breakEvenTriggerPoints} pts)`;
    }
  }

  // 2. Trailing stop
  if (s.trailingStopDistancePoints > 0 && profitPoints > s.trailingStopDistancePoints) {
    const trailDist = s.trailingStopDistancePoints * pt;
    const trailSl = pos.type === 'BUY' ? pos.currentPrice - trailDist : pos.currentPrice + trailDist;
    const baseSl = candidateSl ?? pos.sl;
    const isImprovement =
      pos.type === 'BUY'
        ? baseSl === 0 || trailSl > baseSl + pt * 5
        : baseSl === 0 || trailSl < baseSl - pt * 5;
    if (isImprovement) {
      candidateSl = trailSl;
      reason = `Trailing Stop advanced (distance ${s.trailingStopDistancePoints} pts, +${Math.round(profitPoints)} pts in profit)`;
    }
  }

  if (candidateSl !== null && candidateSl > 0) {
    return { newSl: Number(candidateSl.toFixed(digits)), reason };
  }
  return {};
}

// ==================== DISPATCH HELPER FOR LIVE EVALUATION ====================

export function evaluateRobotOnCandles(
  robot: TradingRobot,
  candles: OHLCCandle[],
  symbolSpec: MarketSymbol
): StrategyEvaluation {
  const idx = candles.length - 1;
  if (idx < 0) {
    return {
      robotId: robot.id,
      symbol: symbolSpec.symbol,
      action: 'HOLD',
      confidence: 0,
      reason: 'No candle data available yet.',
      metrics: {},
      evaluatedAt: new Date().toISOString(),
    };
  }

  if (robot.id === 'crt_ai') {
    return evaluateCRTSignal(candles, idx, robot.settings, symbolSpec);
  }
  if (robot.id === 'straddle_ai') {
    const atr = computeATR(candles, 14);
    return evaluateStraddleSignal(candles, idx, atr, robot.settings, symbolSpec);
  }
  const closes = candles.map(c => c.close);
  const emaFast = computeEMA(closes, robot.settings.emaFast || 9);
  const emaMed = computeEMA(closes, robot.settings.emaMedium || 21);
  const emaSlow = computeEMA(closes, robot.settings.emaSlow || 50);
  const rsi = computeRSI(closes, robot.settings.rsiPeriod || 14);
  const atr = computeATR(candles, 14);
  return evaluateEMAScalperSignal(candles, idx, emaFast, emaMed, emaSlow, rsi, atr, robot.settings, symbolSpec);
}

// ==================== BACKTESTING ENGINE ====================

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) || 1337;
}

function createPrng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function resolveDateRange(req: BacktestRequest): {
  startMs: number;
  endMs: number;
  rangeLabel: string;
  days: number;
} {
  const now = Date.now();
  const dayMs = 86400000;

  if (req.rangePreset === 'custom' && req.startDate && req.endDate) {
    const s = Date.parse(req.startDate);
    const e = Date.parse(req.endDate);
    if (Number.isFinite(s) && Number.isFinite(e) && e > s) {
      const days = Math.max(1, Math.min(730, Math.round((e - s) / dayMs)));
      return {
        startMs: s,
        endMs: e,
        rangeLabel: `${req.startDate} → ${req.endDate} (${days}d)`,
        days,
      };
    }
  }

  if (req.rangePreset === 'daily') {
    return { startMs: now - dayMs, endMs: now, rangeLabel: 'Daily (1 Day)', days: 1 };
  }
  if (req.rangePreset === 'weekly') {
    return { startMs: now - 7 * dayMs, endMs: now, rangeLabel: 'Weekly (7 Days)', days: 7 };
  }
  if (req.rangePreset === 'monthly') {
    return { startMs: now - 30 * dayMs, endMs: now, rangeLabel: 'Monthly (30 Days)', days: 30 };
  }
  if (req.rangePreset === 'multi_month') {
    const m = [2, 3, 6, 9].includes(Number(req.months)) ? Number(req.months) : 3;
    return { startMs: now - m * 30 * dayMs, endMs: now, rangeLabel: `Multi-Month (${m} Months)`, days: m * 30 };
  }
  // yearly
  return { startMs: now - 365 * dayMs, endMs: now, rangeLabel: 'Yearly (12 Months)', days: 365 };
}

/**
 * Generates deterministic multi-regime historical OHLC bars calibrated to the live symbol's
 * real price and volatility profile when the requested range exceeds free API candle windows
 * or when backtesting broker-only indices/synthetics offline.
 */
function generateCalibratedHistoricalCandles(
  symbolSpec: MarketSymbol,
  timeframe: BacktestTimeframe,
  startMs: number,
  endMs: number,
  anchorEndPrice: number
): OHLCCandle[] {
  const tfMinutes: Record<BacktestTimeframe, number> = { M1: 1, M5: 5, M15: 15, H1: 60 };
  const rawStepMs = tfMinutes[timeframe] * 60000;
  const totalSpanMs = Math.max(rawStepMs * 80, endMs - startMs);

  // Cap simulated bars at 2,400 so even 1-year M1/M5 backtests complete in <60ms while covering the full period
  const maxBars = 2400;
  const stepMs = Math.max(rawStepMs, Math.floor(totalSpanMs / maxBars));
  const barCount = Math.min(maxBars, Math.max(120, Math.floor(totalSpanMs / stepMs)));

  const seed = hashSeed(`${symbolSpec.symbol}-${timeframe}-${Math.round(startMs / 86400000)}-${barCount}`);
  const rand = createPrng(seed);

  // Volatility per bar calibrated to asset class & timeframe
  const baseVolPct =
    symbolSpec.category === 'Crypto'
      ? 0.0042
      : symbolSpec.category === 'Synthetics'
        ? 0.0055
        : symbolSpec.category === 'Metals'
          ? 0.0018
          : symbolSpec.category === 'Indices'
            ? 0.0016
            : 0.00075;
  const tfScale = Math.sqrt(stepMs / (15 * 60000));
  const vol = baseVolPct * Math.min(Math.max(tfScale, 0.35), 3.0);

  const candles: OHLCCandle[] = [];
  let price = anchorEndPrice * (0.94 + rand() * 0.12);

  // Alternate realistic market regimes: trend up, consolidation range, liquidity sweep, trend down
  let regime: 'trend_up' | 'trend_down' | 'range' = 'range';
  let regimeRemaining = 18;
  const digits = symbolSpec.digits;

  for (let i = 0; i < barCount; i++) {
    if (regimeRemaining <= 0) {
      const r = rand();
      regime = r < 0.36 ? 'trend_up' : r < 0.7 ? 'trend_down' : 'range';
      regimeRemaining = regime === 'range' ? 12 + Math.floor(rand() * 14) : 16 + Math.floor(rand() * 24);
    }
    regimeRemaining--;

    const drift = regime === 'trend_up' ? vol * 0.24 : regime === 'trend_down' ? -vol * 0.24 : 0;
    const regimeVol = regime === 'range' ? vol * 0.62 : vol * 1.1;

    // Box-Muller approximate normal shock
    const u1 = Math.max(0.0001, rand());
    const u2 = rand();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);

    const open = price;
    const ret = drift + z * regimeVol * 0.65;
    const close = Math.max(symbolSpec.pointSize * 50, open * (1 + ret));

    // Add realistic liquidity sweep wicks periodically
    const sweepBoost = rand() < 0.14 ? 2.1 : 1.0;
    const upperWick = Math.abs(rand() * regimeVol * 0.55 * sweepBoost) * open;
    const lowerWick = Math.abs(rand() * regimeVol * 0.55 * sweepBoost) * open;
    const high = Math.max(open, close) + upperWick;
    const low = Math.max(symbolSpec.pointSize * 10, Math.min(open, close) - lowerWick);

    candles.push({
      time: startMs + i * stepMs,
      open: Number(open.toFixed(digits)),
      high: Number(high.toFixed(digits)),
      low: Number(low.toFixed(digits)),
      close: Number(close.toFixed(digits)),
      volume: Math.round(80 + rand() * 450),
    });

    price = close;
  }

  return candles;
}

export async function runStrategyBacktest(params: {
  request: BacktestRequest;
  robot: TradingRobot;
  riskSettings: RiskManagementSettings;
  brokerConfig: BrokerApiConfig;
  apiKey: string;
  activeAccount: MT5Account | null;
}): Promise<BacktestResult> {
  const { request, robot, riskSettings, brokerConfig, apiKey, activeAccount } = params;

  const symbolSpec: MarketSymbol = getSymbolSpec(request.symbol) || {
    symbol: request.symbol,
    normalizedSymbol: normalizeBrokerSymbolName(request.symbol),
    displayName: request.symbol,
    category: getCanonicalSymbolDef(request.symbol)?.category || 'Forex',
    digits: getCanonicalSymbolDef(request.symbol)?.digits ?? 5,
    pointSize: getCanonicalSymbolDef(request.symbol)?.pointSize ?? 0.00001,
    minLot: 0.01,
    maxLot: 100,
    lotStep: 0.01,
    bid: null,
    ask: null,
    spread: 15,
    enabled: true,
  };

  const mergedSettings: RobotSettings = {
    ...robot.settings,
    ...(request.settings || {}),
    lotType: request.lotType || robot.settings.lotType,
    fixedLot: clampLotSize(request.fixedLot ?? robot.settings.fixedLot, symbolSpec.minLot, symbolSpec.maxLot, symbolSpec.lotStep),
    riskPercent: Math.min(Math.max(Number(request.riskPercent ?? robot.settings.riskPercent) || 1, 0.1), 10),
  };

  const { startMs, endMs, rangeLabel } = resolveDateRange(request);
  const startIso = new Date(startMs).toISOString();
  const endIso = new Date(endMs).toISOString();

  // 1. Load historical OHLC candles (Priority: Connected Broker -> Public Market OHLC -> Calibrated Simulation)
  let candles: OHLCCandle[] = [];
  let dataSource: BacktestResult['dataSource'] = 'calibrated_simulation';
  let dataSourceLabel = 'Calibrated Multi-Regime Simulation (Anchored to Live Price)';

  if (activeAccount && activeAccount.terminalOnline && activeAccount.externalAccountId && apiKey) {
    const brokerCandles = await fetchCandlesFromProvider(
      brokerConfig,
      apiKey,
      activeAccount,
      symbolSpec.brokerSymbol || symbolSpec.symbol,
      request.timeframe,
      startIso,
      endIso,
      1500
    );
    if (brokerCandles.ok && brokerCandles.candles.length >= 60) {
      candles = brokerCandles.candles;
      dataSource = 'broker_candles';
      dataSourceLabel = `TickerAll Broker Historical Candles (${activeAccount.server})`;
    }
  }

  // Try real public market candles (Kraken OHLC) for Daily / Weekly / Monthly ranges when supported
  if (candles.length < 60 && (request.rangePreset === 'daily' || request.rangePreset === 'weekly' || request.rangePreset === 'monthly')) {
    const pubCandles = await fetchPublicMarketCandles(
      symbolSpec.symbol,
      request.timeframe,
      Math.floor(startMs / 1000)
    );
    const filtered = pubCandles.filter(c => c.time >= startMs && c.time <= endMs);
    if (filtered.length >= 60) {
      candles = filtered;
      dataSource = 'market_candles';
      dataSourceLabel = `Live Public Market OHLC (${symbolSpec.normalizedSymbol || symbolSpec.symbol})`;
    }
  }

  if (candles.length < 60) {
    const anchorPrice = getReferencePriceForSymbol(symbolSpec.symbol);
    candles = generateCalibratedHistoricalCandles(symbolSpec, request.timeframe, startMs, endMs, anchorPrice);
    dataSource = 'calibrated_simulation';
    dataSourceLabel = `Calibrated Multi-Regime Series (Anchored @ ${anchorPrice.toFixed(symbolSpec.digits)})`;
  }

  // 2. Precompute indicators once for speed
  const closes = candles.map(c => c.close);
  const emaFast = computeEMA(closes, mergedSettings.emaFast || 9);
  const emaMed = computeEMA(closes, mergedSettings.emaMedium || 21);
  const emaSlow = computeEMA(closes, mergedSettings.emaSlow || 50);
  const rsi = computeRSI(closes, mergedSettings.rsiPeriod || 14);
  const atr = computeATR(candles, 14);

  const startingBalance = Math.max(100, Number(request.startingBalance) || 10000);
  let balance = startingBalance;
  let peakEquity = startingBalance;
  let maxDrawdownAmount = 0;
  let maxDrawdownPercent = 0;

  const spreadCostPrice =
    (symbolSpec.spread ?? getCanonicalSymbolDef(symbolSpec.symbol)?.typicalSpreadPoints ?? 15) *
    symbolSpec.pointSize;

  interface SimOpenTrade {
    id: number;
    side: 'BUY' | 'SELL';
    lots: number;
    entryTime: string;
    entryPrice: number;
    stopLoss: number;
    takeProfit: number;
    initialSl: number;
    movedToBe: boolean;
    trailed: boolean;
    signalReason: string;
  }

  const activeTrades: SimOpenTrade[] = [];
  const closedTrades: BacktestTrade[] = [];
  const equityCurve: BacktestEquityPoint[] = [
    {
      index: 0,
      time: new Date(candles[0].time).toISOString(),
      equity: Number(balance.toFixed(2)),
      drawdownPercent: 0,
    },
  ];

  let nextTradeId = 1;
  let currentDayKey = '';
  let dailyLoss = 0;
  let dailyTrades = 0;

  const closeSimTrade = (
    trade: SimOpenTrade,
    exitPrice: number,
    exitTimeIso: string,
    exitReason: BacktestTrade['exitReason']
  ) => {
    const rawDiff = trade.side === 'BUY' ? exitPrice - trade.entryPrice : trade.entryPrice - exitPrice;
    const netDiff = rawDiff - spreadCostPrice;
    const points = netDiff / symbolSpec.pointSize;
    const usdPerPointPerLot = getUsdPerPointPerLot(symbolSpec.symbol, exitPrice, symbolSpec.pointSize);
    const pnl = Number((points * usdPerPointPerLot * trade.lots).toFixed(2));
    const pnlPercent = balance > 0 ? Number(((pnl / balance) * 100).toFixed(2)) : 0;

    balance = Number((balance + pnl).toFixed(2));
    if (pnl < 0) dailyLoss += Math.abs(pnl);

    if (balance > peakEquity) peakEquity = balance;
    const ddAmt = Math.max(0, peakEquity - balance);
    const ddPct = peakEquity > 0 ? (ddAmt / peakEquity) * 100 : 0;
    if (ddAmt > maxDrawdownAmount) maxDrawdownAmount = ddAmt;
    if (ddPct > maxDrawdownPercent) maxDrawdownPercent = ddPct;

    const pipDivisor = symbolSpec.digits === 5 || symbolSpec.digits === 3 ? 10 : 10;
    const record: BacktestTrade = {
      id: trade.id,
      symbol: symbolSpec.symbol,
      side: trade.side,
      lots: trade.lots,
      entryTime: trade.entryTime,
      exitTime: exitTimeIso,
      entryPrice: Number(trade.entryPrice.toFixed(symbolSpec.digits)),
      exitPrice: Number(exitPrice.toFixed(symbolSpec.digits)),
      stopLoss: Number(trade.stopLoss.toFixed(symbolSpec.digits)),
      takeProfit: Number(trade.takeProfit.toFixed(symbolSpec.digits)),
      exitReason,
      pips: Number((points / pipDivisor).toFixed(1)),
      pnl,
      pnlPercent,
      balanceAfter: balance,
      signalReason: trade.signalReason,
    };

    closedTrades.push(record);
    equityCurve.push({
      index: equityCurve.length,
      time: exitTimeIso,
      equity: balance,
      drawdownPercent: Number(ddPct.toFixed(2)),
      tradeId: record.id,
      pnl,
    });
  };

  // 3. Bar-by-bar simulation loop
  for (let i = 0; i < candles.length; i++) {
    const bar = candles[i];
    const barIso = new Date(bar.time).toISOString();
    const dayKey = barIso.slice(0, 10);
    if (dayKey !== currentDayKey) {
      currentDayKey = dayKey;
      dailyLoss = 0;
      dailyTrades = 0;
    }

    // 3a. Manage active open trades (check SL, TP, Break-Even, Trailing Stop)
    for (let tIdx = activeTrades.length - 1; tIdx >= 0; tIdx--) {
      const tr = activeTrades[tIdx];
      let closed = false;

      if (tr.side === 'BUY') {
        if (bar.low <= tr.stopLoss) {
          const reason: BacktestTrade['exitReason'] = tr.trailed
            ? 'TRAILING_STOP'
            : tr.movedToBe
              ? 'BREAK_EVEN'
              : 'SL';
          closeSimTrade(tr, tr.stopLoss, barIso, reason);
          activeTrades.splice(tIdx, 1);
          closed = true;
        } else if (bar.high >= tr.takeProfit) {
          closeSimTrade(tr, tr.takeProfit, barIso, 'TP');
          activeTrades.splice(tIdx, 1);
          closed = true;
        } else {
          // Break-Even & Trailing Stop update on favorable excursion
          const effPt = getEffectivePointSize(symbolSpec, tr.entryPrice);
          const favorablePts = (bar.high - tr.entryPrice) / effPt;
          if (mergedSettings.breakEvenTriggerPoints > 0 && favorablePts >= mergedSettings.breakEvenTriggerPoints) {
            const beSl = tr.entryPrice + effPt * 5;
            if (beSl > tr.stopLoss) {
              tr.stopLoss = beSl;
              tr.movedToBe = true;
            }
          }
          if (mergedSettings.trailingStopDistancePoints > 0 && favorablePts > mergedSettings.trailingStopDistancePoints) {
            const trailSl = bar.high - mergedSettings.trailingStopDistancePoints * effPt;
            if (trailSl > tr.stopLoss + effPt * 2) {
              tr.stopLoss = trailSl;
              tr.trailed = true;
            }
          }
        }
      } else {
        if (bar.high >= tr.stopLoss) {
          const reason: BacktestTrade['exitReason'] = tr.trailed
            ? 'TRAILING_STOP'
            : tr.movedToBe
              ? 'BREAK_EVEN'
              : 'SL';
          closeSimTrade(tr, tr.stopLoss, barIso, reason);
          activeTrades.splice(tIdx, 1);
          closed = true;
        } else if (bar.low <= tr.takeProfit) {
          closeSimTrade(tr, tr.takeProfit, barIso, 'TP');
          activeTrades.splice(tIdx, 1);
          closed = true;
        } else {
          const effPt = getEffectivePointSize(symbolSpec, tr.entryPrice);
          const favorablePts = (tr.entryPrice - bar.low) / effPt;
          if (mergedSettings.breakEvenTriggerPoints > 0 && favorablePts >= mergedSettings.breakEvenTriggerPoints) {
            const beSl = tr.entryPrice - effPt * 5;
            if (beSl < tr.stopLoss) {
              tr.stopLoss = beSl;
              tr.movedToBe = true;
            }
          }
          if (mergedSettings.trailingStopDistancePoints > 0 && favorablePts > mergedSettings.trailingStopDistancePoints) {
            const trailSl = bar.low + mergedSettings.trailingStopDistancePoints * effPt;
            if (trailSl < tr.stopLoss - effPt * 2) {
              tr.stopLoss = trailSl;
              tr.trailed = true;
            }
          }
        }
      }

      if (closed) continue;
    }

    // 3b. Evaluate strategy entry signal (respecting daily loss, max daily trades, max open trades)
    if (balance <= startingBalance * 0.05) break; // Account blown guard
    if (activeTrades.length >= Math.max(1, mergedSettings.maxOpenTrades)) continue;
    if (riskSettings.maxDailyLossAmount > 0 && dailyLoss >= riskSettings.maxDailyLossAmount) continue;
    if (riskSettings.maxDailyTrades > 0 && dailyTrades >= riskSettings.maxDailyTrades) continue;

    let evaluation: StrategyEvaluation;
    if (robot.id === 'crt_ai') {
      evaluation = evaluateCRTSignal(candles, i, mergedSettings, symbolSpec);
    } else if (robot.id === 'straddle_ai') {
      evaluation = evaluateStraddleSignal(candles, i, atr, mergedSettings, symbolSpec);
    } else {
      evaluation = evaluateEMAScalperSignal(candles, i, emaFast, emaMed, emaSlow, rsi, atr, mergedSettings, symbolSpec);
    }

    if (evaluation.action === 'HOLD') continue;
    if (mergedSettings.tradeDirection === 'buy_only' && evaluation.action === 'SELL') continue;
    if (mergedSettings.tradeDirection === 'sell_only' && evaluation.action === 'BUY') continue;

    const entryPrice = evaluation.entryPrice ?? bar.close;
    const lots = calculatePositionLotSize(mergedSettings, balance, symbolSpec, entryPrice);
    const { stopLoss, takeProfit } = calculateSlTpPrices(evaluation.action, entryPrice, mergedSettings, symbolSpec);

    activeTrades.push({
      id: nextTradeId++,
      side: evaluation.action,
      lots,
      entryTime: barIso,
      entryPrice,
      stopLoss,
      takeProfit,
      initialSl: stopLoss,
      movedToBe: false,
      trailed: false,
      signalReason: evaluation.reason,
    });
    dailyTrades += 1;
  }

  // Close any remaining open positions at final bar close
  const lastBar = candles[candles.length - 1];
  const lastIso = new Date(lastBar.time).toISOString();
  for (const tr of activeTrades) {
    closeSimTrade(tr, lastBar.close, lastIso, 'END_OF_TEST');
  }

  // 4. Aggregate final metrics
  const totalTrades = closedTrades.length;
  const wins = closedTrades.filter(t => t.pnl > 0);
  const losses = closedTrades.filter(t => t.pnl <= 0);
  const grossProfit = Number(wins.reduce((s, t) => s + t.pnl, 0).toFixed(2));
  const grossLoss = Number(Math.abs(losses.reduce((s, t) => s + t.pnl, 0)).toFixed(2));
  const netProfit = Number((balance - startingBalance).toFixed(2));
  const netProfitPercent = Number(((netProfit / startingBalance) * 100).toFixed(2));
  const winRate = totalTrades > 0 ? Number(((wins.length / totalTrades) * 100).toFixed(1)) : 0;
  const profitFactor =
    grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(2)) : grossProfit > 0 ? 9.99 : 0;
  const avgWin = wins.length > 0 ? Number((grossProfit / wins.length).toFixed(2)) : 0;
  const avgLoss = losses.length > 0 ? Number((grossLoss / losses.length).toFixed(2)) : 0;

  return {
    robotId: robot.id,
    robotName: robot.displayName,
    strategyName: robot.strategy,
    symbol: symbolSpec.symbol,
    timeframe: request.timeframe,
    rangePreset: request.rangePreset,
    rangeLabel,
    startDate: new Date(candles[0].time).toISOString(),
    endDate: lastIso,
    dataSource,
    dataSourceLabel,
    candleCount: candles.length,
    startingBalance,
    endingBalance: balance,
    netProfit,
    netProfitPercent,
    grossProfit,
    grossLoss,
    winRate,
    profitFactor,
    totalTrades,
    winningTrades: wins.length,
    losingTrades: losses.length,
    maxDrawdownAmount: Number(maxDrawdownAmount.toFixed(2)),
    maxDrawdownPercent: Number(maxDrawdownPercent.toFixed(2)),
    avgWin,
    avgLoss,
    lotType: mergedSettings.lotType,
    fixedLot: mergedSettings.fixedLot,
    riskPercent: mergedSettings.riskPercent,
    equityCurve,
    trades: closedTrades.reverse(),
    generatedAt: new Date().toISOString(),
  };
}
