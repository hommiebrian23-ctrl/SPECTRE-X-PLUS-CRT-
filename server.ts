import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import http from 'http';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import {
  PROVIDER_PRESETS,
  TICKERALL_BASE_URL,
  assertSafeOutboundHttpsUrl,
  cancelPendingOrderViaProvider,
  closePositionViaProvider,
  connectBrokerAccountViaProvider,
  disconnectTickerAllSession,
  fetchAccountsFromProvider,
  fetchCandlesFromProvider,
  fetchPendingOrdersFromProvider,
  fetchTickerAllAccountDetail,
  formatOrderVolume,
  modifyPositionViaProvider,
  placeOrderViaProvider,
  roundToTickSize,
  validateSafeExternalOrRelativeUrl,
  type PlaceOrderResult,
} from './src/server/brokerApiEngine.ts';
import {
  fetchPublicMarketCandles,
  getContractSizeForSymbol,
  getPreloadedCandles,
  getSyncedSymbolsSnapshot,
  getSymbolSpec,
  getTickCandlesForSymbol,
  normalizeBrokerSymbolName,
  preloadHistoricalCandlesForSymbol,
  registerCustomSymbolName,
  syncSymbolsCatalog,
} from './src/server/symbolSyncManager.ts';
import {
  calculatePositionLotSize,
  calculateSlTpPrices,
  clampLotSize,
  evaluatePositionProtection,
  evaluateRiskChecks,
  evaluateRobotOnCandles,
  getEffectivePointSize,
  runStrategyBacktest,
} from './src/server/strategyEngine.ts';
import type {
  BacktestRequest,
  BacktestTimeframe,
  BacktestTimeRange,
  BrokerApiConfig,
  ExecutionDebugEvent,
  ExecutionDebugTag,
  MarketSymbol,
  MobileReleaseConfig,
  MT5Account,
  MTPlatform,
  OHLCCandle,
  PendingOrder,
  Position,
  PublicAppConfig,
  RiskManagementSettings,
  RobotId,
  RobotLogEntry,
  StrategyEvaluation,
  TradeRecord,
  TradingRobot,
  UserProfile,
} from './src/types/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

// ==================== ADMIN AUTH & SESSION STORE ====================
interface AdminSession {
  token: string;
  createdAt: number;
  expiresAt: number;
}

const ADMIN_SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours
const adminSessions = new Map<string, AdminSession>();

// First-run claimed admin password hash (used ONLY when process.env.ADMIN_PASSCODE is unset/empty)
let claimedAdminCreds: { salt: string; hashHex: string } | null = null;

function hasEnvAdminPasscode(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
}

function isAdminConfigured(): boolean {
  return hasEnvAdminPasscode() || claimedAdminCreds !== null;
}

function hashPasswordScrypt(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString('hex');
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyAdminPassword(candidate: string): boolean {
  if (!candidate || typeof candidate !== 'string') return false;
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return timingSafeStringEqual(candidate, envPass);
  }
  if (!claimedAdminCreds) return false;
  const candidateHash = hashPasswordScrypt(candidate, claimedAdminCreds.salt);
  return timingSafeStringEqual(candidateHash, claimedAdminCreds.hashHex);
}

function issueAdminToken(): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  adminSessions.set(token, {
    token,
    createdAt: now,
    expiresAt: now + ADMIN_SESSION_TTL_MS,
  });
  return token;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ success: false, error: 'Admin authorization required.' });
  }
  const session = adminSessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    if (session) adminSessions.delete(token);
    return res.status(401).json({ success: false, error: 'Admin session expired. Sign in again.' });
  }
  next();
}

// ==================== TICKERALL CLOUD API & APK RELEASE CONFIG ====================
// Primary secret: process.env.TICKERALL_API_KEY (never exposed to browser/APK/GitHub)
let runtimeOverrideTickerAllKey = '';

function getEnvTickerAllApiKey(): string {
  return (process.env.TICKERALL_API_KEY || '').trim();
}

function getActiveTickerAllApiKey(): string {
  return (runtimeOverrideTickerAllKey || getEnvTickerAllApiKey()).trim();
}

let brokerApiConfig: BrokerApiConfig = {
  ...PROVIDER_PRESETS.tickerall,
  hasApiKey: getActiveTickerAllApiKey().length > 0,
  hasEnvApiKey: getEnvTickerAllApiKey().length > 0,
  maskedApiKey: maskApiKey(getActiveTickerAllApiKey()),
  lastSyncStatus: 'idle',
  lastSyncMessage: getActiveTickerAllApiKey()
    ? 'TICKERALL_API_KEY detected. Ready to connect MT4/MT5 accounts via https://api.tickerall.com.'
    : 'Configure TICKERALL_API_KEY in backend Secrets (or Admin Console) to connect MT4/MT5 accounts.',
};

let mobileReleaseConfig: MobileReleaseConfig = {
  apkDownloadUrl: (process.env.APK_DOWNLOAD_URL || '').trim(),
  githubRepoUrl: '',
  apkVersion: '1.0.0',
  apkPopupEnabled: true,
  releaseNotes: 'Direct Android APK install with TickerAll Cloud MT4/MT5 engine — zero PC bridge required.',
};

function maskApiKey(key: string): string {
  if (!key) return '';
  if (key.length <= 6) return '••••••';
  return `${key.slice(0, 4)}••••••${key.slice(-4)}`;
}

function getSafeBrokerApiConfig(): BrokerApiConfig {
  const activeKey = getActiveTickerAllApiKey();
  return {
    ...brokerApiConfig,
    hasApiKey: activeKey.length > 0,
    hasEnvApiKey: getEnvTickerAllApiKey().length > 0,
    maskedApiKey: maskApiKey(activeKey),
  };
}

function getPublicAppConfig(): PublicAppConfig {
  return {
    provider: brokerApiConfig.provider,
    providerLabel: brokerApiConfig.providerLabel,
    dashboardUrl: brokerApiConfig.dashboardUrl,
    hasApiKey: getActiveTickerAllApiKey().length > 0,
    demoOnlyTesting: brokerApiConfig.demoOnlyTesting,
    lastSyncAt: brokerApiConfig.lastSyncAt,
    lastSyncStatus: brokerApiConfig.lastSyncStatus,
    lastSyncMessage: brokerApiConfig.lastSyncMessage,
    mobileRelease: { ...mobileReleaseConfig },
  };
}

// ==================== REAL ACCOUNT & TERMINAL STATE (NO SIMULATED DATA) ====================
let userProfile: UserProfile = {
  id: 'usr-spectre-001',
  name: 'Trader',
  email: 'trader@spectre-ai.com',
  avatarUrl: '/assets/aistudio/image_20261024-170351__9325d73b.png',
  tier: 'pro',
  licenseKey: 'SPECTRE-CLOUD-API-PRO',
  createdAt: new Date().toISOString(),
  isVerified: true,
  activeTradingMode: 'DEMO',
  liveTradingAuthorized: false,
};

let mt5Accounts: MT5Account[] = [];
let openPositions: Position[] = [];
let pendingOrders: PendingOrder[] = [];
let tradeHistory: TradeRecord[] = [];
let brokerSymbols: MarketSymbol[] = getSyncedSymbolsSnapshot();
let robotLogs: RobotLogEntry[] = [];
let executionDebugEvents: ExecutionDebugEvent[] = [];
const executionLocks = new Map<string, boolean>();

let tradingRobots: TradingRobot[] = [
  {
    id: 'crt_ai',
    name: 'CRT SMART TRADER',
    displayName: 'SPECTRE X PLUS (CRT)',
    tagline: 'Candle Range Theory & Liquidity Sweeps',
    strategy: 'CRT (Candle Range Theory)',
    avatar: '/assets/aistudio/image_20261024-170351__9325d73b.png',
    status: 'stopped',
    assignedSymbols: ['XAUUSD', 'EURUSD'],
    settings: {
      lotType: 'risk_percent',
      fixedLot: 0.01,
      riskPercent: 1.0,
      maxOpenTrades: 3,
      stopLossPoints: 250,
      takeProfit1Points: 500,
      takeProfit2Points: 850,
      takeProfit3Points: 1400,
      breakEvenTriggerPoints: 220,
      trailingStopDistancePoints: 180,
      partialProfitPercent: 50,
      tradeDirection: 'both',
      signalSensitivity: 'normal',
      crtTimeframe: '4H',
      crtEntryTimeframe: 'M15',
      crtDetectIFVG: true,
      crtSweepThresholdPips: 8,
    },
    performance: {
      totalTrades: 0,
      winningTrades: 0,
      losingTrades: 0,
      winRate: 0,
      grossProfit: 0,
      grossLoss: 0,
      netProfit: 0,
      profitFactor: 0,
      maxDrawdownPercent: 0,
      todayProfit: 0,
      todayTrades: 0,
    },
  },
  {
    id: 'straddle_ai',
    name: 'SPECTRE STRADDLE',
    displayName: 'SPECTRE STRADDLE V2',
    tagline: 'Automated Breakout & Rejection Confirmation',
    strategy: 'SPECTRE STRADDLE',
    avatar: '/assets/aistudio/image_20261024-170411__3ebd24c6.png',
    status: 'stopped',
    assignedSymbols: ['XAUUSD', 'US30'],
    settings: {
      lotType: 'fixed',
      fixedLot: 0.01,
      riskPercent: 1.0,
      maxOpenTrades: 2,
      stopLossPoints: 300,
      takeProfit1Points: 600,
      takeProfit2Points: 1100,
      breakEvenTriggerPoints: 250,
      trailingStopDistancePoints: 200,
      partialProfitPercent: 60,
      tradeDirection: 'both',
      signalSensitivity: 'normal',
      straddleMode: 'rejection_confirmed',
      pendingOrderDistancePoints: 120,
      m5RejectionConfirmation: true,
      m1EntryConfirmation: true,
      pendingOrderExpirationMinutes: 45,
      tradingSessionFilter: 'all',
      maxSpreadPoints: 25,
    },
    performance: {
      totalTrades: 0,
      winningTrades: 0,
      losingTrades: 0,
      winRate: 0,
      grossProfit: 0,
      grossLoss: 0,
      netProfit: 0,
      profitFactor: 0,
      maxDrawdownPercent: 0,
      todayProfit: 0,
      todayTrades: 0,
    },
  },
  {
    id: 'ema_ai',
    name: 'EMA TREND SCALPER',
    displayName: 'AGGRESSIVE_SNIPER V2.5',
    tagline: '9/21/50 EMA Trend Following & RSI Scalping',
    strategy: 'EMA TREND SCALPER',
    avatar: '/assets/aistudio/image_20261024-170501__6ca1dea0.png',
    status: 'stopped',
    assignedSymbols: ['EURUSD', 'GBPUSD'],
    settings: {
      lotType: 'fixed',
      fixedLot: 0.01,
      riskPercent: 1.0,
      maxOpenTrades: 4,
      stopLossPoints: 180,
      takeProfit1Points: 360,
      takeProfit2Points: 700,
      breakEvenTriggerPoints: 150,
      trailingStopDistancePoints: 120,
      partialProfitPercent: 50,
      tradeDirection: 'both',
      signalSensitivity: 'normal',
      emaFast: 9,
      emaMedium: 21,
      emaSlow: 50,
      rsiPeriod: 14,
      rsiThreshold: 52,
      atrFilterEnabled: true,
      htfTrendFilter: true,
    },
    performance: {
      totalTrades: 0,
      winningTrades: 0,
      losingTrades: 0,
      winRate: 0,
      grossProfit: 0,
      grossLoss: 0,
      netProfit: 0,
      profitFactor: 0,
      maxDrawdownPercent: 0,
      todayProfit: 0,
      todayTrades: 0,
    },
  },
];

let riskSettings: RiskManagementSettings = {
  maxDailyLossAmount: 750.0,
  maxDailyDrawdownPercent: 4.0,
  maxDailyProfitTarget: 1200.0,
  maxDailyTrades: 10,
  maxConsecutiveLosses: 3,
  maxFloatingDrawdownPercent: 5.0,
  closePositionsOnDailyLimit: true,
  closePositionsOnProfitTarget: false,
  brokerTimezone: 'GMT+2 (Server Time)',
  dailyResetTime: '00:00 Server Time',
  todayLoss: 0.0,
  todayProfit: 0.0,
  todayTrades: 0,
  consecutiveLosses: 0,
  isDailyLimitBreached: false,
  isDailyProfitReached: false,
  circuitBreakerActive: false,
};

function addLog(entry: Omit<RobotLogEntry, 'id' | 'timestamp'>) {
  robotLogs.unshift({
    id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toLocaleTimeString(),
    ...entry,
  });
  if (robotLogs.length > 200) {
    robotLogs = robotLogs.slice(0, 200);
  }
}

const SENSITIVE_KEY_RE = /api.?key|authorization|password|secret|bearer|token/i;

function sanitizeDebugData(input: unknown, depth = 0): unknown {
  if (depth > 4 || input === null || input === undefined) return input;
  if (typeof input === 'string') {
    return input.length > 500 ? `${input.slice(0, 500)}…` : input;
  }
  if (typeof input === 'number' || typeof input === 'boolean') return input;
  if (Array.isArray(input)) {
    return input.slice(0, 20).map(item => sanitizeDebugData(item, depth + 1));
  }
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeDebugData(v, depth + 1);
      }
    }
    return out;
  }
  return String(input);
}

function addDebugEvent(entry: {
  tag: ExecutionDebugTag;
  message: string;
  robotId?: RobotId | 'SYSTEM' | 'TEST';
  symbol?: string;
  status?: 'ok' | 'info' | 'warn' | 'error';
  payload?: unknown;
}) {
  executionDebugEvents.unshift({
    id: `dbg-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    timestamp: new Date().toLocaleTimeString('en-US', { hour12: false }),
    tag: entry.tag,
    robotId: entry.robotId,
    symbol: entry.symbol,
    message: entry.message,
    status: entry.status ?? 'info',
    payload: entry.payload !== undefined ? sanitizeDebugData(entry.payload) : undefined,
  });
  if (executionDebugEvents.length > 250) {
    executionDebugEvents = executionDebugEvents.slice(0, 250);
  }
}

function recomputeRobotPerformance(mode: 'DEMO' | 'LIVE') {
  const todayStr = new Date().toDateString();
  const modeHistory = tradeHistory.filter(t => !t.accountType || t.accountType === mode);

  tradingRobots = tradingRobots.map(robot => {
    const rTrades = modeHistory.filter(t => t.robotId === robot.id);
    const totalTrades = rTrades.length;
    const wins = rTrades.filter(t => t.profit > 0);
    const losses = rTrades.filter(t => t.profit < 0);
    const grossProfit = Number(wins.reduce((s, t) => s + t.profit, 0).toFixed(2));
    const grossLoss = Number(Math.abs(losses.reduce((s, t) => s + t.profit, 0)).toFixed(2));
    const netProfit = Number((grossProfit - grossLoss).toFixed(2));
    const winRate = totalTrades > 0 ? Number(((wins.length / totalTrades) * 100).toFixed(1)) : 0;
    const profitFactor = grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(2)) : grossProfit > 0 ? 9.99 : 0;
    const todayTradesList = rTrades.filter(t => new Date(t.closeTime).toDateString() === todayStr);
    const todayProfit = Number(todayTradesList.reduce((s, t) => s + t.profit, 0).toFixed(2));

    return {
      ...robot,
      performance: {
        totalTrades,
        winningTrades: wins.length,
        losingTrades: losses.length,
        winRate,
        grossProfit,
        grossLoss,
        netProfit,
        profitFactor,
        maxDrawdownPercent: 0,
        todayProfit,
        todayTrades: todayTradesList.length,
      },
    };
  });
}

function isAccountVerifiedAndOnline(acc: MT5Account): boolean {
  return (
    acc.status === 'connected' &&
    acc.terminalOnline === true &&
    acc.brokerVerified === true
  );
}

function stopAllRobotsIfNoVerifiedAccount(reason: string) {
  const hasVerified = mt5Accounts.some(isAccountVerifiedAndOnline);
  if (hasVerified) return;

  let anyStopped = false;
  tradingRobots = tradingRobots.map(r => {
    if (r.status === 'running') {
      anyStopped = true;
      return { ...r, status: 'stopped' as const };
    }
    return r;
  });

  if (anyStopped) {
    addLog({
      robotId: 'SYSTEM',
      level: 'alert',
      title: 'Robots Auto-Stopped',
      message: reason,
    });
  }
}

function upsertAccountRecord(account: MT5Account) {
  const existingIdx = mt5Accounts.findIndex(
    a =>
      (account.externalAccountId && a.externalAccountId === account.externalAccountId) ||
      (a.login === account.login && a.server.toLowerCase() === account.server.toLowerCase())
  );
  if (existingIdx >= 0) {
    mt5Accounts[existingIdx] = account;
  } else {
    mt5Accounts.push(account);
  }
}

function replaceAccountPositions(accountId: string, nextPositions: Position[]) {
  openPositions = [
    ...openPositions.filter(p => p.accountId !== accountId),
    ...nextPositions,
  ];
}

function replaceAccountPendingOrders(accountId: string, nextOrders: PendingOrder[]) {
  pendingOrders = [
    ...pendingOrders.filter(o => o.accountId !== accountId),
    ...nextOrders,
  ];
}

function recalculateLiveFloatingPnL() {
  for (const pos of openPositions) {
    const spec = getSymbolSpec(pos.symbol);
    if (!spec || spec.bid === null) continue;
    const digits = spec.digits ?? 2;
    const effPt = getEffectivePointSize(spec, pos.openPrice || spec.bid);
    const liveMark = pos.type === 'BUY' ? spec.bid : (spec.ask ?? spec.bid);
    if (!Number.isFinite(liveMark) || liveMark <= 0) continue;

    pos.currentPrice = parseFloat(liveMark.toFixed(digits));
    const priceDiff = pos.type === 'BUY' ? liveMark - pos.openPrice : pos.openPrice - liveMark;
    const pipsRaw = effPt > 0 ? priceDiff / (effPt * 10) : 0;
    pos.pips = Number(pipsRaw.toFixed(1));

    const contractSize = getContractSizeForSymbol(spec.symbol);
    const estProfit = priceDiff * pos.lots * contractSize;
    if (Number.isFinite(estProfit)) {
      pos.profit = Number(estProfit.toFixed(2));
    }
  }

  for (const ord of pendingOrders) {
    const spec = getSymbolSpec(ord.symbol);
    if (!spec || spec.bid === null) continue;
    const digits = spec.digits ?? 2;
    const isBuy = ord.type === 'BUY_LIMIT' || ord.type === 'BUY_STOP';
    const mark = isBuy ? (spec.ask ?? spec.bid) : spec.bid;
    ord.currentPrice = parseFloat(mark.toFixed(digits));
  }
}

async function syncPendingOrdersForOnlineAccounts() {
  const apiKey = getActiveTickerAllApiKey();
  if (!apiKey) return;
  const onlineAccounts = mt5Accounts.filter(isAccountVerifiedAndOnline);
  for (const acc of onlineAccounts) {
    const res = await fetchPendingOrdersFromProvider(brokerApiConfig, apiKey, acc);
    if (res.ok) {
      replaceAccountPendingOrders(acc.id, res.orders);
    }
  }
}

async function preloadCandlesForActiveSymbols(force = false) {
  const verifiedAcc =
    mt5Accounts.find(a => isAccountVerifiedAndOnline(a) && a.accountType === userProfile.activeTradingMode) ||
    mt5Accounts.find(isAccountVerifiedAndOnline) ||
    null;
  const apiKey = getActiveTickerAllApiKey();

  const targets = new Map<string, { symbol: string; timeframe: BacktestTimeframe }>();
  for (const robot of tradingRobots) {
    const tf: BacktestTimeframe =
      robot.id === 'crt_ai' ? (robot.settings.crtEntryTimeframe || 'M15') : 'M5';
    for (const sym of robot.assignedSymbols) {
      targets.set(`${sym.toUpperCase()}::${tf}`, { symbol: sym, timeframe: tf });
      // Also warm M5 for instant scalping responsiveness
      targets.set(`${sym.toUpperCase()}::M5`, { symbol: sym, timeframe: 'M5' });
    }
  }
  // Ensure XAUUSD is always preloaded for instant demo testing
  targets.set('XAUUSD::M5', { symbol: 'XAUUSD', timeframe: 'M5' });

  const summaries: string[] = [];
  await Promise.all(
    Array.from(targets.values()).map(async ({ symbol, timeframe }) => {
      try {
        const res = await preloadHistoricalCandlesForSymbol({
          symbol,
          timeframe,
          config: brokerApiConfig,
          apiKey,
          activeAccount: verifiedAcc,
          force,
        });
        summaries.push(`${symbol} ${timeframe}:${res.candles.length}(${res.source})`);
      } catch {
        // Non-fatal individual symbol preload failure
      }
    })
  );

  if (summaries.length > 0) {
    addDebugEvent({
      tag: 'SYSTEM',
      robotId: 'SYSTEM',
      status: 'ok',
      message: `Preloaded >=100 historical candles for ${summaries.length} streams (${summaries.slice(0, 6).join(', ')}${summaries.length > 6 ? '…' : ''}).`,
    });
  }
}

async function syncAllFromCloudProvider(silent = false): Promise<{
  ok: boolean;
  status: number;
  accounts: MT5Account[];
  positions: Position[];
  pendingOrders: PendingOrder[];
  message: string;
  errorCode?: string;
  latencyMs: number;
}> {
  const apiKey = getActiveTickerAllApiKey();
  if (!apiKey) {
    const msg = 'TICKERALL_API_KEY is not configured on the backend server. Add TICKERALL_API_KEY in Secrets or Admin Console.';
    brokerApiConfig.lastSyncStatus = 'idle';
    brokerApiConfig.lastSyncMessage = msg;
    return { ok: false, status: 401, accounts: mt5Accounts, positions: openPositions, pendingOrders, message: msg, errorCode: 'MISSING_API_KEY', latencyMs: 0 };
  }

  try {
    const result = await fetchAccountsFromProvider(brokerApiConfig, apiKey, mt5Accounts);
    brokerApiConfig.lastSyncAt = new Date().toISOString();
    brokerApiConfig.lastSyncStatus = result.ok ? 'ok' : 'error';
    brokerApiConfig.lastSyncMessage = result.message;

    if (!result.ok) {
      if (!silent) {
        addLog({
          robotId: 'SYSTEM',
          level: 'error',
          title: 'TickerAll Sync Failed',
          message: result.message,
        });
      }
      return {
        ok: false,
        status: result.status,
        accounts: mt5Accounts,
        positions: openPositions,
        pendingOrders,
        message: result.message,
        errorCode: result.errorCode,
        latencyMs: result.latencyMs,
      };
    }

    const byKey = new Map<string, MT5Account>();
    for (const acc of result.accounts) {
      byKey.set(acc.externalAccountId || acc.id, acc);
    }
    mt5Accounts = Array.from(byKey.values());
    openPositions = result.positions;

    // Also pull resting pending limit/stop orders from TickerAll
    await syncPendingOrdersForOnlineAccounts();
    recalculateLiveFloatingPnL();

    if (mt5Accounts.some(isAccountVerifiedAndOnline)) {
      void preloadCandlesForActiveSymbols(false);
    }

    if (!silent) {
      addLog({
        robotId: 'SYSTEM',
        level: 'info',
        title: 'TickerAll Cloud API Synced',
        message: result.message,
      });
    }

    stopAllRobotsIfNoVerifiedAccount(
      'All robots stopped because TickerAll Cloud API has no verified online accounts.'
    );

    return {
      ok: true,
      status: result.status,
      accounts: mt5Accounts,
      positions: openPositions,
      pendingOrders,
      message: result.message,
      latencyMs: result.latencyMs,
    };
  } catch (err: any) {
    const msg = err?.message || 'Failed to reach https://api.tickerall.com.';
    brokerApiConfig.lastSyncAt = new Date().toISOString();
    brokerApiConfig.lastSyncStatus = 'error';
    brokerApiConfig.lastSyncMessage = msg;
    if (!silent) {
      addLog({
        robotId: 'SYSTEM',
        level: 'error',
        title: 'TickerAll Connection Error',
        message: msg,
      });
    }
    return { ok: false, status: 502, accounts: mt5Accounts, positions: openPositions, pendingOrders, message: msg, latencyMs: 0 };
  }
}

let symbolSyncInFlight = false;
let lastTickDebugLogAt = 0;

async function refreshLiveSymbols(silent = false) {
  if (symbolSyncInFlight) {
    const snap = getSyncedSymbolsSnapshot();
    const syncedCount = snap.filter(s => s.syncStatus === 'synced').length;
    return {
      symbols: snap,
      syncedCount,
      notSyncedCount: snap.length - syncedCount,
      source: 'market_feed' as const,
      syncedAt: new Date().toISOString(),
    };
  }
  symbolSyncInFlight = true;
  try {
    const verifiedAcc =
      mt5Accounts.find(a => isAccountVerifiedAndOnline(a) && a.accountType === userProfile.activeTradingMode) ||
      mt5Accounts.find(isAccountVerifiedAndOnline) ||
      null;
    const result = await syncSymbolsCatalog(brokerApiConfig, getActiveTickerAllApiKey(), verifiedAcc);
    brokerSymbols = result.symbols;
    recalculateLiveFloatingPnL();

    const anyRunning = tradingRobots.some(r => r.status === 'running');
    if (Date.now() - lastTickDebugLogAt >= (anyRunning ? 5000 : 15000)) {
      lastTickDebugLogAt = Date.now();
      const highlights = result.symbols
        .filter(s => s.syncStatus === 'synced' && s.bid !== null)
        .slice(0, 4)
        .map(s => `${s.symbol} ${s.bid}/${s.ask}`)
        .join(' | ');
      if (highlights) {
        addDebugEvent({
          tag: 'TICK',
          robotId: 'SYSTEM',
          status: 'info',
          message: `Live Tick Stream (${result.source}): ${highlights}`,
        });
      }
    }

    if (!silent) {
      addLog({
        robotId: 'SYSTEM',
        level: 'info',
        title: 'Symbols Synchronized',
        message: `Synced ${result.syncedCount}/${result.symbols.length} symbols (${result.source === 'tickerall' ? 'TickerAll Broker' : result.source === 'mixed' ? 'TickerAll + Live Feed' : 'Live Market Feed'}).`,
      });
    }

    // Feed live incoming ticks directly into the active StrategyEngine loop whenever any robot is ON
    if (anyRunning && verifiedAcc && getActiveTickerAllApiKey()) {
      void runLiveStrategyCycle();
    }

    return result;
  } finally {
    symbolSyncInFlight = false;
  }
}

// ==================== UNIFIED ORDER EXECUTOR (MARKET + LIMIT/STOP) ====================
interface ExecuteOrderParams {
  account: MT5Account;
  robotId: RobotId | 'MANUAL';
  spec: MarketSymbol;
  side: 'BUY' | 'SELL';
  orderType: 'market' | 'limit' | 'stop';
  volume: number;
  price?: number;
  stopLoss?: number;
  takeProfit?: number;
  reason: string;
  isTest?: boolean;
}

async function executeOrderPipeline(params: ExecuteOrderParams): Promise<{
  ok: boolean;
  orderResult: PlaceOrderResult;
  position?: Position;
  pendingOrder?: PendingOrder;
}> {
  const { account, robotId, spec, side, orderType, reason, isTest = false } = params;
  const apiKey = getActiveTickerAllApiKey();
  const brokerSymbol = spec.brokerSymbol || spec.symbol;
  const digits = spec.digits ?? 2;
  const pointSize = spec.pointSize || Math.pow(10, -digits);
  const effPt = getEffectivePointSize(spec, spec.bid || params.price || 1);

  const normalizedVolume = formatOrderVolume(
    params.volume,
    spec.minLot ?? 0.01,
    spec.maxLot ?? 100,
    spec.lotStep ?? 0.01
  );

  const liveBid = spec.bid ?? params.price ?? 0;
  const liveAsk = spec.ask ?? liveBid;
  let triggerPrice: number | undefined;

  if (orderType !== 'market') {
    const minOffset = Math.max(effPt * 35, Math.abs(liveAsk - liveBid) * 2.5);
    let candidate = params.price && Number.isFinite(params.price) && params.price > 0 ? params.price : 0;

    if (orderType === 'limit' && side === 'BUY') {
      if (!candidate || candidate >= liveAsk - effPt * 5) {
        candidate = liveAsk - minOffset;
      }
    } else if (orderType === 'limit' && side === 'SELL') {
      if (!candidate || candidate <= liveBid + effPt * 5) {
        candidate = liveBid + minOffset;
      }
    } else if (orderType === 'stop' && side === 'BUY') {
      if (!candidate || candidate <= liveAsk + effPt * 5) {
        candidate = liveAsk + minOffset;
      }
    } else if (orderType === 'stop' && side === 'SELL') {
      if (!candidate || candidate >= liveBid - effPt * 5) {
        candidate = liveBid - minOffset;
      }
    }
    triggerPrice = roundToTickSize(candidate, digits, pointSize);
  }

  const refEntry =
    orderType === 'market'
      ? (side === 'BUY' ? liveAsk : liveBid)
      : (triggerPrice ?? (side === 'BUY' ? liveAsk : liveBid));

  let stopLoss =
    params.stopLoss !== undefined && Number.isFinite(params.stopLoss) && params.stopLoss > 0
      ? roundToTickSize(params.stopLoss, digits, pointSize)
      : undefined;
  let takeProfit =
    params.takeProfit !== undefined && Number.isFinite(params.takeProfit) && params.takeProfit > 0
      ? roundToTickSize(params.takeProfit, digits, pointSize)
      : undefined;

  // Guarantee valid SL/TP side orientation relative to entry/trigger price
  if (stopLoss && refEntry > 0) {
    if (side === 'BUY' && stopLoss >= refEntry) {
      stopLoss = roundToTickSize(refEntry - effPt * 180, digits, pointSize);
    } else if (side === 'SELL' && stopLoss <= refEntry) {
      stopLoss = roundToTickSize(refEntry + effPt * 180, digits, pointSize);
    }
  }
  if (takeProfit && refEntry > 0) {
    if (side === 'BUY' && takeProfit <= refEntry) {
      takeProfit = roundToTickSize(refEntry + effPt * 360, digits, pointSize);
    } else if (side === 'SELL' && takeProfit >= refEntry) {
      takeProfit = roundToTickSize(refEntry - effPt * 360, digits, pointSize);
    }
  }

  const orderTag =
    orderType === 'market'
      ? side
      : `${side}_${orderType.toUpperCase()}` as PendingOrder['type'];

  const requestPreviewPayload: Record<string, unknown> = {
    type: orderType,
    symbol: brokerSymbol,
    side,
    volume: parseFloat(String(normalizedVolume)),
    ...(triggerPrice !== undefined ? { price: triggerPrice } : {}),
    ...(stopLoss !== undefined ? { stopLoss } : {}),
    ...(takeProfit !== undefined ? { takeProfit } : {}),
  };

  addDebugEvent({
    tag: 'API REQUEST',
    robotId: isTest ? 'TEST' : robotId === 'MANUAL' ? 'TEST' : robotId,
    symbol: brokerSymbol,
    status: 'info',
    message: `POST /v1/accounts/${account.externalAccountId}/orders -> ${orderTag} ${normalizedVolume} lots ${brokerSymbol}${triggerPrice ? ` @ ${triggerPrice}` : ' @ MARKET'}`,
    payload: requestPreviewPayload,
  });

  const orderRes = await placeOrderViaProvider(brokerApiConfig, apiKey, account, {
    type: orderType,
    symbol: brokerSymbol,
    side,
    volume: normalizedVolume,
    price: triggerPrice,
    stopLoss,
    takeProfit,
    comment: isTest ? 'SPECTRE_TEST_ORDER' : `SPECTRE_${String(robotId).toUpperCase()}`,
    digits,
    pointSize,
    minLot: spec.minLot,
    maxLot: spec.maxLot,
    lotStep: spec.lotStep,
  });

  if (!orderRes.ok) {
    addDebugEvent({
      tag: 'API RESPONSE',
      robotId: isTest ? 'TEST' : robotId === 'MANUAL' ? 'TEST' : robotId,
      symbol: brokerSymbol,
      status: 'error',
      message: `HTTP ${orderRes.status ?? 400} ${orderRes.errorCode || 'ORDER_REJECTED'}: ${orderRes.error || 'Broker rejected order.'}`,
      payload: orderRes.raw ?? (orderRes.rawText ? { rawText: orderRes.rawText } : undefined),
    });
    return { ok: false, orderResult: orderRes };
  }

  const generatedTicket = orderRes.ticket || Math.floor(100000 + Math.random() * 899999);
  const resolvedPrice = roundToTickSize(orderRes.filledPrice ?? refEntry, digits, pointSize);

  addDebugEvent({
    tag: 'API RESPONSE',
    robotId: isTest ? 'TEST' : robotId === 'MANUAL' ? 'TEST' : robotId,
    symbol: brokerSymbol,
    status: 'ok',
    message: `HTTP ${orderRes.status ?? 200} FILLED/PLACED -> ${orderTag} #${generatedTicket} (${orderRes.orderId || generatedTicket}) @ ${resolvedPrice} | SL ${stopLoss ?? 'None'} | TP ${takeProfit ?? 'None'}`,
    payload: orderRes.raw ?? { orderId: orderRes.orderId, ticket: generatedTicket, filledPrice: resolvedPrice },
  });

  if (orderType === 'market') {
    const newPos: Position = {
      ticket: generatedTicket,
      externalPositionId: orderRes.orderId || String(generatedTicket),
      accountId: account.id,
      accountType: account.accountType,
      symbol: brokerSymbol,
      type: side,
      lots: normalizedVolume,
      openPrice: resolvedPrice,
      currentPrice: resolvedPrice,
      sl: stopLoss ?? 0,
      tp: takeProfit ?? 0,
      profit: 0,
      pips: 0,
      swap: 0,
      openTime: new Date().toISOString(),
      robotId: robotId === 'MANUAL' ? 'ema_ai' : robotId,
      magicNumber: 1001,
      comment: isTest ? 'SPECTRE_TEST_ORDER' : reason.slice(0, 80),
    };
    openPositions = [
      newPos,
      ...openPositions.filter(p => p.ticket !== newPos.ticket && p.externalPositionId !== newPos.externalPositionId),
    ];
    riskSettings.todayTrades += 1;

    addLog({
      robotId: robotId === 'MANUAL' ? 'SYSTEM' : robotId,
      level: 'execution',
      title: `${isTest ? 'Test ' : ''}Market Executed: ${side} ${brokerSymbol} (${normalizedVolume} Lots)`,
      message: `Ticket #${generatedTicket} @ ${resolvedPrice} | SL: ${stopLoss ?? 'None'} | TP: ${takeProfit ?? 'None'} | ${reason}`,
    });

    // Reconcile against live broker positions in background
    void syncAllFromCloudProvider(true);
    return { ok: true, orderResult: orderRes, position: newPos };
  }

  const newPending: PendingOrder = {
    ticket: generatedTicket,
    externalOrderId: orderRes.orderId || String(generatedTicket),
    accountId: account.id,
    accountType: account.accountType,
    symbol: brokerSymbol,
    type: orderTag as PendingOrder['type'],
    lots: normalizedVolume,
    price: triggerPrice ?? resolvedPrice,
    currentPrice: side === 'BUY' ? liveAsk : liveBid,
    sl: stopLoss ?? 0,
    tp: takeProfit ?? 0,
    expiration: 'GTC',
    status: 'pending',
    createdAt: new Date().toISOString(),
    comment: isTest ? 'SPECTRE_TEST_LIMIT' : reason.slice(0, 80),
    robotId,
    magicNumber: 1001,
  };
  pendingOrders = [
    newPending,
    ...pendingOrders.filter(o => o.ticket !== newPending.ticket && o.externalOrderId !== newPending.externalOrderId),
  ];

  addLog({
    robotId: robotId === 'MANUAL' ? 'SYSTEM' : robotId,
    level: 'execution',
    title: `${isTest ? 'Test ' : ''}Pending Placed: ${orderTag} ${brokerSymbol} (${normalizedVolume} Lots)`,
    message: `Order #${generatedTicket} @ ${newPending.price} | SL: ${stopLoss ?? 'None'} | TP: ${takeProfit ?? 'None'} | ${reason}`,
  });

  return { ok: true, orderResult: orderRes, pendingOrder: newPending };
}

// ==================== LIVE STRATEGY EXECUTION & RISK ENGINE LOOP ====================
let strategyCycleInFlight = false;
const lastSignalCandleByKey = new Map<string, number>();
const lastHoldLogAtByKey = new Map<string, number>();

async function runLiveStrategyCycle(targetRobotId?: RobotId): Promise<StrategyEvaluation[]> {
  const evaluations: StrategyEvaluation[] = [];
  if (strategyCycleInFlight) return evaluations;

  const activeRobots = tradingRobots.filter(
    r => r.status === 'running' && (!targetRobotId || r.id === targetRobotId)
  );
  if (activeRobots.length === 0) return evaluations;

  const verifiedAccount =
    mt5Accounts.find(a => isAccountVerifiedAndOnline(a) && a.accountType === userProfile.activeTradingMode) ||
    mt5Accounts.find(isAccountVerifiedAndOnline) ||
    null;

  if (!verifiedAccount) return evaluations;
  const apiKey = getActiveTickerAllApiKey();
  if (!apiKey) return evaluations;

  strategyCycleInFlight = true;
  try {
    // 1. Check floating & daily loss circuit breaker first
    const floatingLoss = openPositions
      .filter(p => p.accountId === verifiedAccount.id && p.profit < 0)
      .reduce((sum, p) => sum + Math.abs(p.profit), 0);

    const totalDailyLoss = riskSettings.todayLoss + floatingLoss;
    if (
      riskSettings.maxDailyLossAmount > 0 &&
      totalDailyLoss >= riskSettings.maxDailyLossAmount &&
      !riskSettings.circuitBreakerActive
    ) {
      riskSettings.isDailyLimitBreached = true;
      riskSettings.circuitBreakerActive = true;
      addLog({
        robotId: 'SYSTEM',
        level: 'alert',
        title: 'Circuit Breaker Triggered (Max Daily Loss)',
        message: `Daily loss $${totalDailyLoss.toFixed(2)} reached limit $${riskSettings.maxDailyLossAmount}. Pausing new entries.`,
      });
      addDebugEvent({
        tag: 'RISK',
        robotId: 'SYSTEM',
        status: 'error',
        message: `Circuit Breaker tripped: Daily loss $${totalDailyLoss.toFixed(2)} >= $${riskSettings.maxDailyLossAmount}.`,
      });
      if (riskSettings.closePositionsOnDailyLimit) {
        for (const pos of [...openPositions].filter(p => p.accountId === verifiedAccount.id)) {
          const closeRes = await closePositionViaProvider(brokerApiConfig, apiKey, verifiedAccount, pos);
          if (closeRes.ok) {
            openPositions = openPositions.filter(p => p.ticket !== pos.ticket);
            addLog({
              robotId: pos.robotId,
              level: 'execution',
              title: `Circuit Breaker Closed #${pos.ticket}`,
              message: `Auto-closed ${pos.symbol} (${pos.lots} lots) on daily loss breach.`,
            });
          }
        }
      }
      return evaluations;
    }

    // 2. Manage Break-Even & Trailing Stop on active open positions
    for (const pos of openPositions.filter(p => p.accountId === verifiedAccount.id)) {
      const ownerRobot = tradingRobots.find(r => r.id === pos.robotId && r.status === 'running');
      if (!ownerRobot) continue;
      const spec = getSymbolSpec(pos.symbol);
      if (!spec) continue;
      const protection = evaluatePositionProtection(pos, ownerRobot, spec);
      if (protection.newSl !== undefined && protection.reason) {
        const modRes = await modifyPositionViaProvider(
          brokerApiConfig,
          apiKey,
          verifiedAccount,
          pos,
          protection.newSl,
          pos.tp
        );
        if (modRes.ok) {
          pos.sl = protection.newSl;
          addLog({
            robotId: ownerRobot.id,
            level: 'execution',
            title: `Risk Protection Updated #${pos.ticket}`,
            message: `${pos.symbol}: SL moved to ${protection.newSl} — ${protection.reason}.`,
          });
        } else {
          addLog({
            robotId: ownerRobot.id,
            level: 'error',
            title: `SL Protection Failed #${pos.ticket}`,
            message: modRes.error || 'Broker rejected SL modification.',
          });
        }
      }
    }

    // 3. Evaluate each running robot on its assigned symbols
    for (const robot of activeRobots) {
      const tf: BacktestTimeframe =
        robot.id === 'crt_ai'
          ? (robot.settings.crtEntryTimeframe || 'M15')
          : 'M5';

      for (const symName of robot.assignedSymbols) {
        const spec = getSymbolSpec(symName);
        if (!spec || spec.syncStatus !== 'synced' || spec.bid === null) {
          const skipKey = `${robot.id}:${symName}:unsynced`;
          const lastSkip = lastHoldLogAtByKey.get(skipKey) || 0;
          if (Date.now() - lastSkip > 45000) {
            lastHoldLogAtByKey.set(skipKey, Date.now());
            addLog({
              robotId: robot.id,
              level: 'alert',
              title: `Skipped ${symName} (Not Synced)`,
              message: spec?.syncReason || `${symName} is not receiving valid live ticks. Resync symbols before trading.`,
            });
            addDebugEvent({
              tag: 'RISK',
              robotId: robot.id,
              symbol: symName,
              status: 'warn',
              message: `Skipped ${symName}: Symbol not synced (${spec?.syncReason || 'no live bid'}).`,
            });
          }
          continue;
        }

        // Always guarantee >=100 preloaded historical candles so indicators never return NaN
        let preloaded = getPreloadedCandles(spec.symbol, tf);
        if (!preloaded || preloaded.candles.length < 100) {
          preloaded = await preloadHistoricalCandlesForSymbol({
            symbol: spec.symbol,
            timeframe: tf,
            config: brokerApiConfig,
            apiKey,
            activeAccount: verifiedAccount,
            force: false,
          });
        }
        const candles = preloaded.candles;

        if (candles.length < 25) {
          continue;
        }

        const evalRes = evaluateRobotOnCandles(robot, candles, spec);
        evaluations.push(evalRes);

        const latestCandleTime = candles[candles.length - 1].time;
        const evalKey = `${robot.id}:${spec.symbol}`;
        const sensitivityLabel = robot.settings.signalSensitivity === 'aggressive' ? 'AGGRESSIVE' : 'NORMAL';

        // Print explicit strategy evaluation into Execution Debug Console
        const lastDebugKey = `${evalKey}:dbg`;
        const lastDebugAt = lastHoldLogAtByKey.get(lastDebugKey) || 0;
        if (evalRes.action !== 'HOLD' || Date.now() - lastDebugAt > 12000) {
          lastHoldLogAtByKey.set(lastDebugKey, Date.now());
          addDebugEvent({
            tag: 'STRATEGY',
            robotId: robot.id,
            symbol: spec.symbol,
            status: evalRes.action === 'HOLD' ? 'info' : 'ok',
            message: `[${robot.id.toUpperCase()} · ${sensitivityLabel} · ${tf} · ${candles.length} bars] ${evalRes.action}${evalRes.orderType && evalRes.action !== 'HOLD' ? ` (${evalRes.orderType.toUpperCase()})` : ''}: ${evalRes.reason}`,
          });
        }

        if (evalRes.action === 'HOLD') {
          const lastLogAt = lastHoldLogAtByKey.get(evalKey) || 0;
          if (Date.now() - lastLogAt > 60000) {
            lastHoldLogAtByKey.set(evalKey, Date.now());
            addLog({
              robotId: robot.id,
              level: 'info',
              title: `Scanning ${spec.symbol} (${tf} · ${sensitivityLabel})`,
              message: evalRes.reason,
            });
          }
          continue;
        }

        // Prevent duplicate order triggers on the exact same candle (only stamped AFTER successful dispatch!)
        if (lastSignalCandleByKey.get(evalKey) === latestCandleTime) {
          continue;
        }

        // Execution lock per robot+symbol — ALWAYS released in finally so it never gets stuck on error
        if (executionLocks.get(evalKey)) {
          continue;
        }
        executionLocks.set(evalKey, true);

        try {
          addLog({
            robotId: robot.id,
            level: 'signal',
            title: `${evalRes.action} ${(evalRes.orderType || 'market').toUpperCase()} Signal (${spec.symbol})`,
            message: evalRes.reason,
          });

          // Risk Management Gatekeeper (checks open positions + resting pending orders)
          const riskCheck = evaluateRiskChecks({
            robot,
            side: evalRes.action,
            symbolSpec: spec,
            account: verifiedAccount,
            openPositions,
            pendingOrders,
            riskSettings,
          });

          if (!riskCheck.allowed) {
            addLog({
              robotId: robot.id,
              level: 'alert',
              title: `Entry Skipped (${spec.symbol})`,
              message: riskCheck.reason,
            });
            addDebugEvent({
              tag: 'RISK',
              robotId: robot.id,
              symbol: spec.symbol,
              status: 'warn',
              message: `Order blocked by risk gate: ${riskCheck.reason}`,
            });
            continue;
          }

          const primaryOrderType = evalRes.orderType || 'market';
          const entryPrice =
            primaryOrderType === 'market'
              ? (evalRes.action === 'BUY'
                  ? (spec.ask ?? evalRes.entryPrice ?? candles[candles.length - 1].close)
                  : (spec.bid ?? evalRes.entryPrice ?? candles[candles.length - 1].close))
              : (evalRes.limitPrice ?? evalRes.entryPrice ?? candles[candles.length - 1].close);

          const volume = calculatePositionLotSize(
            robot.settings,
            verifiedAccount.equity || verifiedAccount.balance,
            spec,
            entryPrice
          );
          const { stopLoss, takeProfit } = calculateSlTpPrices(evalRes.action, entryPrice, robot.settings, spec);

          robot.lastSignal = {
            symbol: spec.symbol,
            type: evalRes.action,
            price: entryPrice,
            time: evalRes.evaluatedAt,
            reason: evalRes.reason,
          };

          const primaryExec = await executeOrderPipeline({
            account: verifiedAccount,
            robotId: robot.id,
            spec,
            side: evalRes.action,
            orderType: primaryOrderType,
            volume,
            price: primaryOrderType === 'market' ? undefined : entryPrice,
            stopLoss,
            takeProfit,
            reason: evalRes.reason,
          });

          let anySucceeded = primaryExec.ok;

          if (!primaryExec.ok) {
            addLog({
              robotId: robot.id,
              level: 'error',
              title: `Order Rejected (${spec.brokerSymbol || spec.symbol})`,
              message: primaryExec.orderResult.error || `TickerAll rejected ${evalRes.action} ${volume} lots.`,
            });
          }

          // If strategy emitted a paired leg (e.g. SPECTRE STRADDLE BUY_STOP + SELL_STOP bracket), send second leg too
          if (evalRes.secondaryOrder) {
            const sec = evalRes.secondaryOrder;
            const secSlTp = calculateSlTpPrices(sec.side, sec.price, robot.settings, spec);
            const secExec = await executeOrderPipeline({
              account: verifiedAccount,
              robotId: robot.id,
              spec,
              side: sec.side,
              orderType: sec.orderType,
              volume,
              price: sec.price,
              stopLoss: secSlTp.stopLoss,
              takeProfit: secSlTp.takeProfit,
              reason: sec.reason || `${sec.side} ${sec.orderType.toUpperCase()} paired breakout leg`,
            });
            if (secExec.ok) anySucceeded = true;
          }

          // Only lock this candle AFTER at least one real order succeeded!
          if (anySucceeded) {
            lastSignalCandleByKey.set(evalKey, latestCandleTime);
          }
        } finally {
          executionLocks.delete(evalKey);
        }
      }
    }
  } catch (err: any) {
    addLog({
      robotId: 'SYSTEM',
      level: 'error',
      title: 'Strategy Engine Error',
      message: err?.message || 'Unexpected error during live strategy cycle.',
    });
    addDebugEvent({
      tag: 'SYSTEM',
      robotId: 'SYSTEM',
      status: 'error',
      message: `StrategyEngine exception: ${err?.message || 'Unknown error'}`,
    });
  } finally {
    strategyCycleInFlight = false;
  }

  return evaluations;
}

// Initial symbol sync + historical candle preload on boot
void refreshLiveSymbols(true).then(() => preloadCandlesForActiveSymbols(true));

// High-frequency live tick stream: 5s cadence when active robots or verified accounts exist, 15s when idle
let lastSymbolRefreshTickAt = 0;
setInterval(() => {
  const hasActive = tradingRobots.some(r => r.status === 'running') || mt5Accounts.some(isAccountVerifiedAndOnline);
  const cadenceMs = hasActive ? 5000 : 15000;
  if (Date.now() - lastSymbolRefreshTickAt >= cadenceMs) {
    lastSymbolRefreshTickAt = Date.now();
    void refreshLiveSymbols(true);
  }
}, 2500);

setInterval(() => {
  if (getActiveTickerAllApiKey() && mt5Accounts.length > 0) {
    void syncAllFromCloudProvider(true);
  }
}, 20000);

async function startServer() {
  const app = express();
  const PORT = parseInt(process.env.PORT || '3000', 10);

  app.use(express.json({ limit: '15mb' }));

  // ==================== PUBLIC APP CONFIG (SAFE NON-SECRET FIELDS ONLY) ====================
  app.get('/api/public/app-config', (req: Request, res: Response) => {
    res.json({ success: true, config: getPublicAppConfig() });
  });

  // ==================== ADMIN AUTH & CONFIG ROUTES ====================
  app.get('/api/admin/auth-status', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    const session = token ? adminSessions.get(token) : undefined;
    const authenticated = Boolean(session && session.expiresAt > Date.now());
    res.json({
      success: true,
      needsSetup: !isAdminConfigured(),
      usesEnvPasscode: hasEnvAdminPasscode(),
      authenticated,
    });
  });

  app.post('/api/admin/setup', (req: Request, res: Response) => {
    if (isAdminConfigured()) {
      return res.status(403).json({
        success: false,
        error: hasEnvAdminPasscode()
          ? 'Admin passcode is locked via server environment configuration.'
          : 'Admin password has already been claimed. Please sign in.',
      });
    }
    const { passcode } = req.body || {};
    if (typeof passcode !== 'string' || passcode.trim().length < 6) {
      return res.status(400).json({
        success: false,
        error: 'Choose an admin password with at least 6 characters.',
      });
    }
    const salt = crypto.randomBytes(16).toString('hex');
    claimedAdminCreds = {
      salt,
      hashHex: hashPasswordScrypt(passcode.trim(), salt),
    };
    const token = issueAdminToken();
    addLog({
      robotId: 'SYSTEM',
      level: 'info',
      title: 'Admin Console Claimed',
      message: 'Initial admin credentials configured on server.',
    });
    res.json({ success: true, token, config: getSafeBrokerApiConfig(), mobileRelease: mobileReleaseConfig });
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    if (!isAdminConfigured()) {
      return res.status(400).json({
        success: false,
        needsSetup: true,
        error: 'Set up your initial admin password first.',
      });
    }
    const { passcode } = req.body || {};
    if (typeof passcode !== 'string' || !verifyAdminPassword(passcode.trim())) {
      return res.status(401).json({ success: false, error: 'Invalid admin password.' });
    }
    const token = issueAdminToken();
    res.json({ success: true, token, config: getSafeBrokerApiConfig(), mobileRelease: mobileReleaseConfig });
  });

  app.post('/api/admin/logout', requireAdminAuth, (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) adminSessions.delete(token);
    res.json({ success: true });
  });

  app.get('/api/admin/config', requireAdminAuth, (req: Request, res: Response) => {
    res.json({
      success: true,
      brokerApi: getSafeBrokerApiConfig(),
      mobileRelease: mobileReleaseConfig,
      presets: PROVIDER_PRESETS,
    });
  });

  app.put('/api/admin/config', requireAdminAuth, async (req: Request, res: Response) => {
    try {
      const { brokerApi, apiKey, clearApiKey, mobileRelease } = req.body || {};

      if (brokerApi && typeof brokerApi === 'object') {
        const preset = PROVIDER_PRESETS.tickerall;
        const nextBaseUrl = String(brokerApi.baseUrl ?? preset.baseUrl).trim() || TICKERALL_BASE_URL;
        await assertSafeOutboundHttpsUrl(nextBaseUrl);

        const nextDashboardUrl = validateSafeExternalOrRelativeUrl(
          String(brokerApi.dashboardUrl ?? preset.dashboardUrl),
          false
        );

        brokerApiConfig = {
          ...brokerApiConfig,
          provider: 'tickerall',
          providerLabel: 'TickerAll Cloud API',
          dashboardUrl: nextDashboardUrl || preset.dashboardUrl,
          baseUrl: nextBaseUrl,
          accountsEndpoint: preset.accountsEndpoint,
          sessionsEndpoint: preset.sessionsEndpoint,
          positionsEndpoint: preset.positionsEndpoint,
          ordersEndpoint: preset.ordersEndpoint,
          authHeaderName: 'Authorization',
          authPrefix: 'Bearer ',
          demoOnlyTesting: Boolean(brokerApi.demoOnlyTesting),
        };
      }

      if (clearApiKey === true) {
        runtimeOverrideTickerAllKey = '';
      } else if (typeof apiKey === 'string' && apiKey.trim().length > 0) {
        runtimeOverrideTickerAllKey = apiKey.trim();
      }

      const activeKey = getActiveTickerAllApiKey();
      brokerApiConfig.hasApiKey = activeKey.length > 0;
      brokerApiConfig.hasEnvApiKey = getEnvTickerAllApiKey().length > 0;
      brokerApiConfig.maskedApiKey = maskApiKey(activeKey);

      if (mobileRelease && typeof mobileRelease === 'object') {
        const nextApkUrl = validateSafeExternalOrRelativeUrl(
          String(mobileRelease.apkDownloadUrl ?? mobileReleaseConfig.apkDownloadUrl),
          true
        );
        const nextGithubUrl = validateSafeExternalOrRelativeUrl(
          String(mobileRelease.githubRepoUrl ?? mobileReleaseConfig.githubRepoUrl),
          false
        );

        mobileReleaseConfig = {
          apkDownloadUrl: nextApkUrl,
          githubRepoUrl: nextGithubUrl,
          apkVersion: String(mobileRelease.apkVersion ?? mobileReleaseConfig.apkVersion).trim().slice(0, 24) || '1.0.0',
          apkPopupEnabled:
            mobileRelease.apkPopupEnabled !== undefined
              ? Boolean(mobileRelease.apkPopupEnabled)
              : mobileReleaseConfig.apkPopupEnabled,
          releaseNotes: String(mobileRelease.releaseNotes ?? mobileReleaseConfig.releaseNotes).trim().slice(0, 240),
        };
      }

      addLog({
        robotId: 'SYSTEM',
        level: 'info',
        title: 'TickerAll Admin Config Updated',
        message: `Endpoint: ${brokerApiConfig.baseUrl} · Demo-only filter: ${brokerApiConfig.demoOnlyTesting ? 'ON' : 'OFF'}.`,
      });

      res.json({
        success: true,
        brokerApi: getSafeBrokerApiConfig(),
        mobileRelease: mobileReleaseConfig,
      });
    } catch (err: any) {
      res.status(400).json({
        success: false,
        error: err?.message || 'Invalid admin configuration parameters.',
      });
    }
  });

  app.post('/api/admin/test-connection', requireAdminAuth, async (req: Request, res: Response) => {
    const syncResult = await syncAllFromCloudProvider(false);
    const httpStatus = syncResult.ok ? 200 : syncResult.status >= 400 ? syncResult.status : 400;
    res.status(httpStatus).json({
      success: syncResult.ok,
      upstreamStatus: syncResult.status,
      errorCode: syncResult.errorCode,
      latencyMs: syncResult.latencyMs,
      accountCount: syncResult.accounts.length,
      message: syncResult.message,
      brokerApi: getSafeBrokerApiConfig(),
    });
  });

  // ==================== AUTH & USER PROFILE ====================
  app.get('/api/auth/me', (req: Request, res: Response) => {
    res.json({ success: true, user: userProfile });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ success: false, error: 'Email is required' });
    }
    userProfile.email = email;
    if (email.includes('@')) {
      userProfile.name = email.split('@')[0].toUpperCase();
    }
    res.json({ success: true, user: userProfile });
  });

  app.post('/api/auth/signup', (req: Request, res: Response) => {
    const { name, email } = req.body;
    if (!name || !email) {
      return res.status(400).json({ success: false, error: 'Name and email are required' });
    }
    userProfile.name = name;
    userProfile.email = email;
    userProfile.createdAt = new Date().toISOString();
    res.json({ success: true, user: userProfile });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    res.json({ success: true, message: 'Logged out successfully' });
  });

  app.put('/api/auth/profile', (req: Request, res: Response) => {
    const { name, email, activeTradingMode, liveTradingAuthorized } = req.body;
    if (name) userProfile.name = name;
    if (email) userProfile.email = email;
    if (activeTradingMode) {
      userProfile.activeTradingMode = activeTradingMode;
      recomputeRobotPerformance(activeTradingMode);
    }
    if (liveTradingAuthorized !== undefined) userProfile.liveTradingAuthorized = liveTradingAuthorized;
    res.json({ success: true, user: userProfile });
  });

  // ==================== TICKERALL CLOUD MT4/MT5 ACCOUNTS ====================
  app.get('/api/mt5/accounts', (req: Request, res: Response) => {
    res.json({ success: true, accounts: mt5Accounts });
  });

  app.post('/api/mt5/accounts/sync-provider', async (req: Request, res: Response) => {
    const result = await syncAllFromCloudProvider(false);
    const httpStatus = result.ok ? 200 : result.status >= 400 ? result.status : 400;
    res.status(httpStatus).json({
      success: result.ok,
      upstreamStatus: result.status,
      errorCode: result.errorCode,
      accounts: result.accounts,
      positions: result.positions,
      latencyMs: result.latencyMs,
      message: result.message,
      error: result.ok ? undefined : result.message,
    });
  });

  app.post('/api/mt5/accounts', async (req: Request, res: Response) => {
    const { name, broker, platform, login, account, password, server, terminalType } = req.body || {};

    const rawServer = String(server || '').trim();
    const rawLogin = String(login ?? account ?? '').trim();
    const rawPassword = typeof password === 'string' ? password : '';
    const resolvedPlatform: MTPlatform =
      String(platform || broker || 'mt5').trim().toLowerCase() === 'mt4' ? 'mt4' : 'mt5';

    // Validate required MT5/MT4 login fields before calling TickerAll
    if (!rawServer) {
      return res.status(400).json({
        success: false,
        errorCode: 'MISSING_SERVER',
        error: 'Exact MT5/MT4 broker server name is required (e.g. Deriv-Demo or Exness-MT5Trial14).',
      });
    }

    if (!rawLogin) {
      return res.status(400).json({
        success: false,
        errorCode: 'MISSING_ACCOUNT',
        error: 'MT5/MT4 login number is required.',
      });
    }

    if (!/^\d{4,15}$/.test(rawLogin)) {
      return res.status(400).json({
        success: false,
        errorCode: 'INVALID_ACCOUNT_NUMBER',
        error: 'MT5/MT4 login must be a numeric account number (4-15 digits). Do not enter a Cloud Account ID or TickerAll API key.',
      });
    }

    if (!rawPassword) {
      return res.status(400).json({
        success: false,
        errorCode: 'MISSING_PASSWORD',
        error: 'MT5/MT4 trading password is required.',
      });
    }

    const apiKey = getActiveTickerAllApiKey();
    const result = await connectBrokerAccountViaProvider(brokerApiConfig, apiKey, {
      name: name ? String(name).trim() : undefined,
      brokerLabel: broker && !/^mt[45]$/i.test(String(broker).trim()) ? String(broker).trim() : undefined,
      platform: resolvedPlatform,
      login: rawLogin,
      password: rawPassword,
      server: rawServer,
      terminalType: terminalType === 'WEB' || terminalType === 'CLIENT' ? terminalType : 'MOBILE',
    });

    if (!result.ok || !result.account) {
      const httpStatus = result.status && result.status >= 400 && result.status < 600 ? result.status : 400;
      addLog({
        robotId: 'SYSTEM',
        level: 'error',
        title: `TickerAll Session Failed (${httpStatus})`,
        message: result.error || 'Could not establish MT5/MT4 broker session via TickerAll.',
      });
      return res.status(httpStatus).json({
        success: false,
        upstreamStatus: result.status,
        errorCode: result.errorCode,
        error: result.error || 'Could not establish MT5/MT4 broker session via TickerAll.',
      });
    }

    upsertAccountRecord(result.account);
    if (Array.isArray(result.positions)) {
      replaceAccountPositions(result.account.id, result.positions);
    }

    // Align active mode when a DEMO account connects so dashboard immediately renders it
    if (result.account.accountType === 'DEMO' && userProfile.activeTradingMode !== 'DEMO') {
      userProfile.activeTradingMode = 'DEMO';
    }

    addLog({
      robotId: 'SYSTEM',
      level: 'info',
      title: `TickerAll Session Connected (${result.account.accountType})`,
      message: `Connected ${result.account.platform?.toUpperCase() || 'MT5'} #${result.account.login} on ${result.account.server} (ID: ${result.account.externalAccountId}) | Balance: ${result.account.balance} ${result.account.currency} | Equity: ${result.account.equity} ${result.account.currency}.`,
    });

    // Immediately sync symbols, pending orders, and preload >=100 historical candles for instant EA execution
    void refreshLiveSymbols(true).then(() => preloadCandlesForActiveSymbols(true));
    void syncPendingOrdersForOnlineAccounts();

    res.json({
      success: true,
      account: result.account,
      positions: result.positions || [],
      session: result.session,
    });
  });

  app.post('/api/mt5/accounts/:id/test', async (req: Request, res: Response) => {
    const { id } = req.params;
    const account = mt5Accounts.find(a => a.id === id);
    if (!account) return res.status(404).json({ success: false, error: 'Account not found' });

    const apiKey = getActiveTickerAllApiKey();
    if (!account.externalAccountId) {
      return res.status(400).json({
        success: false,
        verified: false,
        status: 'OFFLINE',
        error: 'Account has no saved TickerAll accountId. Reconnect using your MT5 credentials.',
      });
    }

    const detail = await fetchTickerAllAccountDetail(brokerApiConfig, apiKey, account.externalAccountId, {
      accountId: account.externalAccountId,
      login: account.login,
      server: account.server,
      platform: account.platform,
      brokerLabel: account.broker,
      name: account.name,
      isDemo: account.isDemo,
    });

    if (detail.ok && detail.account) {
      upsertAccountRecord(detail.account);
      replaceAccountPositions(detail.account.id, detail.positions);
      const isVerifiedOnline = isAccountVerifiedAndOnline(detail.account);
      return res.json({
        success: isVerifiedOnline,
        verified: Boolean(detail.account.brokerVerified),
        pingMs: detail.latencyMs,
        status: isVerifiedOnline ? 'ONLINE' : (detail.account.rawStatus || 'OFFLINE').toUpperCase(),
        account: detail.account,
        message: isVerifiedOnline
          ? `TickerAll verified #${detail.account.login} (${detail.account.accountType}) — Balance: ${detail.account.balance} ${detail.account.currency}, Equity: ${detail.account.equity} ${detail.account.currency}.`
          : `TickerAll status for #${detail.account.login}: ${detail.account.rawStatus || 'offline'}.`,
      });
    }

    account.status = 'disconnected';
    account.terminalOnline = false;
    account.brokerVerified = false;
    account.verificationError = detail.error;

    return res.status(detail.status >= 400 ? detail.status : 400).json({
      success: false,
      verified: false,
      upstreamStatus: detail.status,
      errorCode: detail.errorCode,
      requiresPassword: detail.errorCode === 'BROKER_ACCOUNT_NOT_HOT' || detail.status === 409,
      pingMs: detail.latencyMs,
      status: 'OFFLINE',
      message: detail.error || `Account #${account.login} is offline on TickerAll.`,
      error: detail.error || `Account #${account.login} is offline on TickerAll.`,
    });
  });

  app.post('/api/mt5/accounts/:id/connect', async (req: Request, res: Response) => {
    const { id } = req.params;
    const { password } = req.body || {};
    const account = mt5Accounts.find(a => a.id === id);
    if (!account) return res.status(404).json({ success: false, error: 'Account not found' });

    const apiKey = getActiveTickerAllApiKey();

    // If user supplied MT5 trading password, re-establish session cleanly via POST /v1/sessions
    if (typeof password === 'string' && password.length > 0) {
      const reconnectRes = await connectBrokerAccountViaProvider(brokerApiConfig, apiKey, {
        name: account.name,
        brokerLabel: account.broker,
        platform: account.platform || 'mt5',
        login: account.login,
        password,
        server: account.server,
        terminalType: 'MOBILE',
      });

      if (!reconnectRes.ok || !reconnectRes.account) {
        const httpStatus = reconnectRes.status && reconnectRes.status >= 400 ? reconnectRes.status : 400;
        addLog({
          robotId: 'SYSTEM',
          level: 'error',
          title: `Session Reconnect Failed (${httpStatus})`,
          message: reconnectRes.error || `Failed to reconnect #${account.login}.`,
        });
        return res.status(httpStatus).json({
          success: false,
          verified: false,
          upstreamStatus: reconnectRes.status,
          errorCode: reconnectRes.errorCode,
          error: reconnectRes.error,
          message: reconnectRes.error,
        });
      }

      upsertAccountRecord(reconnectRes.account);
      if (Array.isArray(reconnectRes.positions)) {
        replaceAccountPositions(reconnectRes.account.id, reconnectRes.positions);
      }

      addLog({
        robotId: 'SYSTEM',
        level: 'info',
        title: `Session Reconnected (${reconnectRes.account.accountType})`,
        message: `Reconnected #${reconnectRes.account.login} on ${reconnectRes.account.server} | Balance: ${reconnectRes.account.balance} ${reconnectRes.account.currency}.`,
      });

      return res.json({
        success: true,
        verified: isAccountVerifiedAndOnline(reconnectRes.account),
        account: reconnectRes.account,
        positions: reconnectRes.positions || [],
        message: `Reconnected #${reconnectRes.account.login} via TickerAll (Balance: ${reconnectRes.account.balance} ${reconnectRes.account.currency}).`,
      });
    }

    // Otherwise check live status on GET /v1/accounts/{accountId}
    if (!account.externalAccountId) {
      return res.status(409).json({
        success: false,
        verified: false,
        requiresPassword: true,
        errorCode: 'RECONNECT_CREDENTIALS_REQUIRED',
        error: 'Enter your MT5 trading password to establish a TickerAll session.',
        message: 'Enter your MT5 trading password to establish a TickerAll session.',
      });
    }

    const detail = await fetchTickerAllAccountDetail(brokerApiConfig, apiKey, account.externalAccountId, {
      accountId: account.externalAccountId,
      login: account.login,
      server: account.server,
      platform: account.platform,
      brokerLabel: account.broker,
      name: account.name,
      isDemo: account.isDemo,
    });

    if (detail.ok && detail.account && isAccountVerifiedAndOnline(detail.account)) {
      upsertAccountRecord(detail.account);
      replaceAccountPositions(detail.account.id, detail.positions);
      return res.json({
        success: true,
        verified: true,
        account: detail.account,
        positions: detail.positions,
        message: `Synced #${detail.account.login} via TickerAll — Balance: ${detail.account.balance} ${detail.account.currency}, Equity: ${detail.account.equity} ${detail.account.currency}.`,
      });
    }

    const isCooledOrOffline =
      detail.status === 409 ||
      detail.errorCode === 'BROKER_ACCOUNT_NOT_HOT' ||
      (detail.ok && detail.account && !isAccountVerifiedAndOnline(detail.account));

    if (detail.ok && detail.account) {
      upsertAccountRecord(detail.account);
    }

    const errMessage =
      detail.error ||
      `TickerAll session for #${account.login} is currently offline. Enter your MT5 trading password to reconnect.`;

    return res.status(isCooledOrOffline ? 409 : detail.status >= 400 ? detail.status : 400).json({
      success: false,
      verified: false,
      requiresPassword: isCooledOrOffline,
      upstreamStatus: detail.status,
      errorCode: detail.errorCode || (isCooledOrOffline ? 'BROKER_ACCOUNT_NOT_HOT' : undefined),
      account: detail.account || account,
      error: errMessage,
      message: errMessage,
    });
  });

  app.post('/api/mt5/accounts/:id/disconnect', async (req: Request, res: Response) => {
    const { id } = req.params;
    const account = mt5Accounts.find(a => a.id === id);
    if (!account) return res.status(404).json({ success: false, error: 'Account not found' });

    const apiKey = getActiveTickerAllApiKey();
    if (apiKey && account.externalAccountId) {
      await disconnectTickerAllSession(brokerApiConfig, apiKey, account.externalAccountId);
    }

    account.status = 'disconnected';
    account.rawStatus = 'offline';
    account.hot = false;
    account.terminalOnline = false;
    account.brokerVerified = false;
    account.verificationStatus = 'unverified';
    account.verificationError = 'Session disconnected by user. Reconnect with your MT5 password to resume.';

    addLog({
      robotId: 'SYSTEM',
      level: 'alert',
      title: 'TickerAll Session Disconnected',
      message: `Disconnected #${account.login} (${account.server}) via DELETE /v1/sessions/${account.externalAccountId || ''}.`,
    });

    stopAllRobotsIfNoVerifiedAccount('Stopped active robots because the connected TickerAll MT5 session was disconnected.');
    res.json({ success: true, account, robots: tradingRobots });
  });

  app.delete('/api/mt5/accounts/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    const target = mt5Accounts.find(a => a.id === id);
    if (target?.externalAccountId) {
      const apiKey = getActiveTickerAllApiKey();
      if (apiKey) {
        await disconnectTickerAllSession(brokerApiConfig, apiKey, target.externalAccountId).catch(() => {});
      }
    }
    mt5Accounts = mt5Accounts.filter(a => a.id !== id);
    if (target) {
      openPositions = openPositions.filter(p => p.accountId !== target.id);
      addLog({
        robotId: 'SYSTEM',
        level: 'info',
        title: 'Cloud Account Removed',
        message: `Removed account #${target.login} (${target.broker}).`,
      });
      stopAllRobotsIfNoVerifiedAccount('Stopped active robots because the verified cloud broker account was removed.');
    }
    res.json({ success: true, message: 'Account deleted', robots: tradingRobots });
  });

  // ==================== BROKER SYMBOLS & SYNC MANAGER ====================
  app.get('/api/mt5/symbols', (req: Request, res: Response) => {
    const symbols = getSyncedSymbolsSnapshot();
    const syncedCount = symbols.filter(s => s.syncStatus === 'synced').length;
    res.json({
      success: true,
      symbols,
      syncedCount,
      notSyncedCount: symbols.length - syncedCount,
    });
  });

  app.post('/api/mt5/symbols/resync', async (req: Request, res: Response) => {
    const result = await refreshLiveSymbols(false);
    res.json({
      success: true,
      ...result,
      message: `Resynced symbols: ${result.syncedCount} Synced / Good, ${result.notSyncedCount} Not Synced.`,
    });
  });

  app.post('/api/mt5/symbols/custom', async (req: Request, res: Response) => {
    const rawSymbol = String(req.body?.symbol || '').trim();
    if (!rawSymbol || rawSymbol.length > 40 || !/^[A-Za-z0-9._\-\s/+#]+$/.test(rawSymbol)) {
      return res.status(400).json({
        success: false,
        error: 'Enter a valid broker symbol name (letters, numbers, ., -, _, /, +, #).',
      });
    }
    const clean = registerCustomSymbolName(rawSymbol);
    const result = await refreshLiveSymbols(true);
    const added = result.symbols.find(s => s.symbol === clean);
    addLog({
      robotId: 'SYSTEM',
      level: 'info',
      title: `Custom Symbol Added (${clean})`,
      message: added?.syncStatus === 'synced'
        ? `Mapped ${clean} → ${added.normalizedSymbol || clean} and synced live price (${added.bid}).`
        : `${clean} added (${added?.syncReason || 'awaiting broker feed'}).`,
    });
    res.json({
      success: true,
      symbol: added,
      symbols: result.symbols,
    });
  });

  // ==================== ROBOTS & STRATEGY CONTROLS ====================
  app.get('/api/mt5/robots', (req: Request, res: Response) => {
    recomputeRobotPerformance(userProfile.activeTradingMode);
    res.json({ success: true, robots: tradingRobots });
  });

  app.put('/api/mt5/robots/:id/status', (req: Request, res: Response) => {
    const { id } = req.params;
    const { status } = req.body;
    const robot = tradingRobots.find(r => r.id === id);
    if (!robot) return res.status(404).json({ success: false, error: 'Robot not found' });

    if (status === 'running') {
      const verifiedConnected = mt5Accounts.filter(isAccountVerifiedAndOnline);

      if (verifiedConnected.length === 0) {
        robot.status = 'stopped';
        const errorMsg = !getActiveTickerAllApiKey()
          ? `Cannot start: Configure TICKERALL_API_KEY in Secrets (or Admin Console) and connect a verified Demo or Live MT4/MT5 account first.`
          : `Cannot start: No verified online account found on ${brokerApiConfig.providerLabel}. Connect or sync a real Demo/Live MT4/MT5 broker account first.`;

        addLog({
          robotId: robot.id,
          level: 'error',
          title: 'Start Blocked (No Verified Cloud Account)',
          message: errorMsg,
        });

        return res.status(400).json({
          success: false,
          code: 'BROKER_VERIFICATION_REQUIRED',
          error: errorMsg,
          robot,
        });
      }

      const activeModeAccount = verifiedConnected.find(a => a.accountType === userProfile.activeTradingMode);
      const selectedVerifiedAccount = activeModeAccount || verifiedConnected[0];

      if (selectedVerifiedAccount && selectedVerifiedAccount.accountType !== userProfile.activeTradingMode) {
        if (selectedVerifiedAccount.accountType === 'LIVE' && !userProfile.liveTradingAuthorized) {
          robot.status = 'stopped';
          return res.status(400).json({
            success: false,
            code: 'LIVE_AUTH_REQUIRED',
            error: `Verified LIVE account #${selectedVerifiedAccount.login} is connected. Authorize Live Trading risk terms to start.`,
            robot,
          });
        }
        userProfile.activeTradingMode = selectedVerifiedAccount.accountType;
      }

      robot.status = 'running';
      const sizingDesc =
        robot.settings.lotType === 'fixed'
          ? `${robot.settings.fixedLot.toFixed(2)} Fixed Lots`
          : `${robot.settings.riskPercent}% Risk`;
      addLog({
        robotId: robot.id,
        level: 'info',
        title: `Robot State: RUNNING (${selectedVerifiedAccount.accountType})`,
        message: `${robot.displayName} (${robot.strategy}) started on #${selectedVerifiedAccount.login} | ${sizingDesc} | SL ${robot.settings.stopLossPoints} / TP ${robot.settings.takeProfit1Points} pts | Symbols: ${robot.assignedSymbols.join(', ')}.`,
      });

      // Immediately warm >=100 historical candles and run first live evaluation pass
      void preloadCandlesForActiveSymbols(false).then(() => runLiveStrategyCycle(robot.id));

      return res.json({
        success: true,
        robot,
        verifiedAccount: selectedVerifiedAccount,
        activeTradingMode: userProfile.activeTradingMode,
      });
    }

    robot.status = status === 'paused' ? 'paused' : 'stopped';
    addLog({
      robotId: robot.id,
      level: 'alert',
      title: `Robot State: ${robot.status.toUpperCase()}`,
      message: `${robot.displayName} set to ${robot.status.toUpperCase()} on ${brokerApiConfig.providerLabel}.`,
    });

    res.json({ success: true, robot });
  });

  app.put('/api/mt5/robots/:id/settings', (req: Request, res: Response) => {
    const { id } = req.params;
    const { settings } = req.body || {};
    const robot = tradingRobots.find(r => r.id === id);
    if (!robot) return res.status(404).json({ success: false, error: 'Robot not found' });
    if (!settings || typeof settings !== 'object') {
      return res.status(400).json({ success: false, error: 'Valid settings object is required.' });
    }

    const nextSettings = { ...robot.settings, ...settings };
    nextSettings.fixedLot = clampLotSize(Number(nextSettings.fixedLot), 0.01, 100, 0.01);
    nextSettings.riskPercent = Number(Math.min(10, Math.max(0.1, Number(nextSettings.riskPercent) || 1)).toFixed(2));
    nextSettings.maxOpenTrades = Math.min(20, Math.max(1, Math.round(Number(nextSettings.maxOpenTrades) || 1)));
    nextSettings.stopLossPoints = Math.max(10, Math.round(Number(nextSettings.stopLossPoints) || 200));
    nextSettings.takeProfit1Points = Math.max(15, Math.round(Number(nextSettings.takeProfit1Points) || 400));
    nextSettings.breakEvenTriggerPoints = Math.max(0, Math.round(Number(nextSettings.breakEvenTriggerPoints) || 0));
    nextSettings.trailingStopDistancePoints = Math.max(0, Math.round(Number(nextSettings.trailingStopDistancePoints) || 0));
    nextSettings.lotType = nextSettings.lotType === 'risk_percent' ? 'risk_percent' : 'fixed';
    nextSettings.signalSensitivity = nextSettings.signalSensitivity === 'aggressive' ? 'aggressive' : 'normal';

    robot.settings = nextSettings;
    addLog({
      robotId: robot.id,
      level: 'info',
      title: 'Strategy & Lot Settings Updated',
      message: `${robot.displayName}: ${nextSettings.lotType === 'fixed' ? `${nextSettings.fixedLot.toFixed(2)} Lots` : `${nextSettings.riskPercent}% Risk`} | Sensitivity: ${nextSettings.signalSensitivity.toUpperCase()} | SL ${nextSettings.stopLossPoints} / TP ${nextSettings.takeProfit1Points} pts | Max Open: ${nextSettings.maxOpenTrades}.`,
    });

    // Re-evaluate right away if this robot is currently running
    if (robot.status === 'running') {
      void runLiveStrategyCycle(robot.id);
    }
    res.json({ success: true, robot });
  });

  app.post('/api/mt5/robots/:id/symbols', (req: Request, res: Response) => {
    const { id } = req.params;
    const { symbols } = req.body;
    const robot = tradingRobots.find(r => r.id === id);
    if (!robot) return res.status(404).json({ success: false, error: 'Robot not found' });

    robot.assignedSymbols = Array.isArray(symbols) ? symbols.map(s => String(s).trim()).filter(Boolean) : [];
    for (const sym of robot.assignedSymbols) {
      if (!getSymbolSpec(sym)) {
        registerCustomSymbolName(sym);
      }
    }
    // Immediately refresh ticks and preload >=100 historical candles for the newly assigned symbols
    void refreshLiveSymbols(true).then(() => preloadCandlesForActiveSymbols(true));
    addLog({
      robotId: robot.id,
      level: 'info',
      title: 'Trading Symbols Updated',
      message: `${robot.displayName} assigned instruments: ${robot.assignedSymbols.join(', ') || 'None'}.`,
    });
    res.json({ success: true, robot });
  });

  app.post('/api/mt5/robots/:id/evaluate', async (req: Request, res: Response) => {
    const { id } = req.params;
    const robot = tradingRobots.find(r => r.id === id);
    if (!robot) return res.status(404).json({ success: false, error: 'Robot not found' });
    const evaluations = await runLiveStrategyCycle(robot.id);
    res.json({ success: true, evaluations, logs: robotLogs.slice(0, 20) });
  });

  // ==================== STRATEGY BACKTESTING ENGINE ====================
  app.post('/api/backtest/run', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const robotId = String(body.robotId || '') as RobotId;
      const robot = tradingRobots.find(r => r.id === robotId);
      if (!robot) {
        return res.status(400).json({
          success: false,
          error: 'Invalid robotId. Must be crt_ai, straddle_ai, or ema_ai.',
        });
      }

      const symbol = String(body.symbol || robot.assignedSymbols[0] || 'XAUUSD').trim();
      if (!symbol || symbol.length > 40) {
        return res.status(400).json({ success: false, error: 'Select a valid trading symbol to backtest.' });
      }

      const validTimeframes: BacktestTimeframe[] = ['M1', 'M5', 'M15', 'H1'];
      const timeframe: BacktestTimeframe = validTimeframes.includes(body.timeframe) ? body.timeframe : 'M15';

      const validRanges: BacktestTimeRange[] = ['daily', 'weekly', 'monthly', 'multi_month', 'yearly', 'custom'];
      const rangePreset: BacktestTimeRange = validRanges.includes(body.rangePreset) ? body.rangePreset : 'monthly';

      const startingBalance = Math.min(10000000, Math.max(100, Number(body.startingBalance) || 10000));
      const lotType = body.lotType === 'risk_percent' ? 'risk_percent' : 'fixed';
      const fixedLot = clampLotSize(Number(body.fixedLot ?? robot.settings.fixedLot), 0.01, 100, 0.01);
      const riskPercent = Number(Math.min(10, Math.max(0.1, Number(body.riskPercent ?? robot.settings.riskPercent) || 1)).toFixed(2));

      const backtestReq: BacktestRequest = {
        robotId: robot.id,
        symbol,
        timeframe,
        rangePreset,
        months: body.months ? Number(body.months) : undefined,
        startDate: typeof body.startDate === 'string' ? body.startDate : undefined,
        endDate: typeof body.endDate === 'string' ? body.endDate : undefined,
        startingBalance,
        lotType,
        fixedLot,
        riskPercent,
        settings: body.settings && typeof body.settings === 'object' ? body.settings : undefined,
      };

      const verifiedAccount =
        mt5Accounts.find(a => isAccountVerifiedAndOnline(a) && a.accountType === userProfile.activeTradingMode) ||
        mt5Accounts.find(isAccountVerifiedAndOnline) ||
        null;

      const result = await runStrategyBacktest({
        request: backtestReq,
        robot,
        riskSettings,
        brokerConfig: brokerApiConfig,
        apiKey: getActiveTickerAllApiKey(),
        activeAccount: verifiedAccount,
      });

      addLog({
        robotId: robot.id,
        level: 'info',
        title: `Backtest Completed (${symbol} · ${timeframe})`,
        message: `${robot.strategy} [${result.rangeLabel}] — ${result.totalTrades} trades, Win Rate ${result.winRate}%, Net ${result.netProfit >= 0 ? '+' : ''}$${result.netProfit.toFixed(2)} (${result.netProfitPercent}%), Max DD ${result.maxDrawdownPercent}%.`,
      });

      res.json({ success: true, result });
    } catch (err: any) {
      res.status(500).json({
        success: false,
        error: err?.message || 'Backtest execution failed.',
      });
    }
  });

  // ==================== POSITIONS, PENDING ORDERS, TEST ORDERS & DEBUG CONSOLE ====================
  app.get('/api/mt5/positions', (req: Request, res: Response) => {
    const mode = userProfile.activeTradingMode;
    const filtered = openPositions.filter(p => !p.accountType || p.accountType === mode);
    res.json({ success: true, positions: filtered });
  });

  app.get('/api/mt5/pending-orders', (req: Request, res: Response) => {
    const mode = userProfile.activeTradingMode;
    const filtered = pendingOrders.filter(o => !o.accountType || o.accountType === mode);
    res.json({ success: true, pendingOrders: filtered });
  });

  app.delete('/api/mt5/pending-orders/:ticket', async (req: Request, res: Response) => {
    const rawTicket = String(req.params.ticket || '').trim();
    const ticketNum = parseInt(rawTicket, 10);
    const ord = pendingOrders.find(
      o => o.ticket === ticketNum || o.externalOrderId === rawTicket
    );
    if (!ord) {
      return res.status(404).json({ success: false, error: 'Pending order not found.' });
    }

    const targetAccount =
      mt5Accounts.find(a => a.id === ord.accountId) || mt5Accounts.find(isAccountVerifiedAndOnline);
    if (!targetAccount || !isAccountVerifiedAndOnline(targetAccount)) {
      return res.status(400).json({
        success: false,
        error: `No online ${brokerApiConfig.providerLabel} account connected to cancel pending order.`,
      });
    }

    const orderRef = ord.externalOrderId || ord.ticket;
    addDebugEvent({
      tag: 'API REQUEST',
      robotId: ord.robotId === 'MANUAL' ? 'TEST' : ord.robotId,
      symbol: ord.symbol,
      status: 'info',
      message: `DELETE /v1/accounts/${targetAccount.externalAccountId}/orders/${orderRef}`,
    });

    const cancelRes = await cancelPendingOrderViaProvider(
      brokerApiConfig,
      getActiveTickerAllApiKey(),
      targetAccount,
      orderRef
    );

    if (!cancelRes.ok) {
      addDebugEvent({
        tag: 'API RESPONSE',
        robotId: ord.robotId === 'MANUAL' ? 'TEST' : ord.robotId,
        symbol: ord.symbol,
        status: 'error',
        message: `HTTP ${cancelRes.status ?? 400} Cancel Failed: ${cancelRes.error || 'Broker rejected cancellation.'}`,
        payload: cancelRes.raw,
      });
      const httpStatus = cancelRes.status && cancelRes.status >= 400 ? cancelRes.status : 400;
      return res.status(httpStatus).json({
        success: false,
        error: cancelRes.error || 'Failed to cancel pending order.',
        errorCode: cancelRes.errorCode,
      });
    }

    pendingOrders = pendingOrders.filter(o => o.ticket !== ord.ticket);
    addDebugEvent({
      tag: 'API RESPONSE',
      robotId: ord.robotId === 'MANUAL' ? 'TEST' : ord.robotId,
      symbol: ord.symbol,
      status: 'ok',
      message: `HTTP ${cancelRes.status ?? 200} Pending Order #${ord.ticket} (${ord.type} ${ord.symbol}) cancelled.`,
      payload: cancelRes.raw,
    });
    addLog({
      robotId: ord.robotId === 'MANUAL' ? 'SYSTEM' : ord.robotId,
      level: 'execution',
      title: `Pending Order Cancelled #${ord.ticket}`,
      message: `Cancelled ${ord.type} ${ord.symbol} (${ord.lots} lots @ ${ord.price}).`,
    });

    res.json({ success: true, ticket: ord.ticket, pendingOrders });
  });

  app.get('/api/mt5/debug-console', (req: Request, res: Response) => {
    const limit = Math.min(250, Math.max(10, parseInt(String(req.query.limit || '120'), 10) || 120));
    res.json({
      success: true,
      events: executionDebugEvents.slice(0, limit),
    });
  });

  app.delete('/api/mt5/debug-console', (req: Request, res: Response) => {
    executionDebugEvents = [];
    res.json({ success: true, events: [] });
  });

  app.post('/api/mt5/orders/test', async (req: Request, res: Response) => {
    const { mode, symbol: requestedSymbol, volume: rawVol } = req.body || {};
    const validModes = ['market_buy', 'limit_order', 'limit_buy', 'limit_sell'];
    const resolvedMode = validModes.includes(String(mode)) ? String(mode) : 'market_buy';

    const verifiedAccount =
      mt5Accounts.find(a => isAccountVerifiedAndOnline(a) && a.accountType === userProfile.activeTradingMode) ||
      mt5Accounts.find(isAccountVerifiedAndOnline) ||
      null;

    if (!verifiedAccount) {
      const msg = 'No verified online MT4/MT5 demo or live account connected. Connect your TickerAll account first.';
      addDebugEvent({
        tag: 'API RESPONSE',
        robotId: 'TEST',
        symbol: requestedSymbol ? String(requestedSymbol) : undefined,
        status: 'error',
        message: `Test Order Blocked (400): ${msg}`,
      });
      return res.status(400).json({
        success: false,
        errorCode: 'NO_VERIFIED_ACCOUNT',
        error: msg,
        debugEvents: executionDebugEvents.slice(0, 30),
      });
    }

    if (!getActiveTickerAllApiKey()) {
      const msg = 'TICKERALL_API_KEY is not configured on the backend server.';
      addDebugEvent({
        tag: 'API RESPONSE',
        robotId: 'TEST',
        status: 'error',
        message: `Test Order Blocked (401): ${msg}`,
      });
      return res.status(401).json({
        success: false,
        errorCode: 'MISSING_API_KEY',
        error: msg,
        debugEvents: executionDebugEvents.slice(0, 30),
      });
    }

    // Ensure fresh live bid/ask before firing the test order
    const allSyms = getSyncedSymbolsSnapshot();
    let spec: MarketSymbol | undefined =
      (requestedSymbol ? getSymbolSpec(String(requestedSymbol).trim()) : undefined) ||
      getSymbolSpec('XAUUSD') ||
      allSyms.find(s => s.syncStatus === 'synced' && s.bid !== null) ||
      allSyms[0];

    if (!spec || spec.bid === null) {
      await refreshLiveSymbols(true);
      spec =
        (requestedSymbol ? getSymbolSpec(String(requestedSymbol).trim()) : undefined) ||
        getSymbolSpec('XAUUSD') ||
        getSyncedSymbolsSnapshot().find(s => s.syncStatus === 'synced' && s.bid !== null);
    }

    if (!spec || spec.bid === null) {
      const msg = `Symbol ${requestedSymbol || 'XAUUSD'} does not have a live bid/ask tick yet. Resync symbols first.`;
      addDebugEvent({
        tag: 'API RESPONSE',
        robotId: 'TEST',
        symbol: requestedSymbol ? String(requestedSymbol) : 'XAUUSD',
        status: 'error',
        message: `Test Order Blocked (400): ${msg}`,
      });
      return res.status(400).json({
        success: false,
        errorCode: 'SYMBOL_NOT_SYNCED',
        error: msg,
        debugEvents: executionDebugEvents.slice(0, 30),
      });
    }

    const resolvedSpec = spec;
    const volume = formatOrderVolume(
      rawVol !== undefined ? parseFloat(String(rawVol)) : 0.01,
      resolvedSpec.minLot ?? 0.01,
      resolvedSpec.maxLot ?? 100,
      resolvedSpec.lotStep ?? 0.01
    );

    const digits = resolvedSpec.digits ?? 2;
    const effPt = getEffectivePointSize(resolvedSpec, resolvedSpec.bid!);
    const liveBid = resolvedSpec.bid!;
    const liveAsk = resolvedSpec.ask ?? liveBid;

    const isLimit = resolvedMode !== 'market_buy';
    const side: 'BUY' | 'SELL' = resolvedMode === 'limit_sell' ? 'SELL' : 'BUY';
    const orderType: 'market' | 'limit' = isLimit ? 'limit' : 'market';

    const entryPrice = isLimit
      ? roundToTickSize(
          side === 'BUY' ? liveAsk - effPt * 120 : liveBid + effPt * 120,
          digits,
          resolvedSpec.pointSize
        )
      : side === 'BUY'
        ? liveAsk
        : liveBid;

    const stopLoss = roundToTickSize(
      side === 'BUY' ? entryPrice - effPt * 250 : entryPrice + effPt * 250,
      digits,
      resolvedSpec.pointSize
    );
    const takeProfit = roundToTickSize(
      side === 'BUY' ? entryPrice + effPt * 500 : entryPrice - effPt * 500,
      digits,
      resolvedSpec.pointSize
    );

    const execRes = await executeOrderPipeline({
      account: verifiedAccount,
      robotId: 'MANUAL',
      spec: resolvedSpec,
      side,
      orderType,
      volume,
      price: isLimit ? entryPrice : undefined,
      stopLoss,
      takeProfit,
      reason: isLimit ? `Manual Test ${side}_LIMIT (${volume} lots)` : `Manual Test Market ${side} (${volume} lots)`,
      isTest: true,
    });

    if (!execRes.ok) {
      const httpStatus = execRes.orderResult.status && execRes.orderResult.status >= 400 ? execRes.orderResult.status : 400;
      return res.status(httpStatus).json({
        success: false,
        errorCode: execRes.orderResult.errorCode,
        error: execRes.orderResult.error || 'Broker rejected test order.',
        orderResult: execRes.orderResult,
        debugEvents: executionDebugEvents.slice(0, 30),
      });
    }

    return res.json({
      success: true,
      orderResult: execRes.orderResult,
      position: execRes.position,
      pendingOrder: execRes.pendingOrder,
      debugEvents: executionDebugEvents.slice(0, 30),
    });
  });

  app.post('/api/mt5/positions/close', async (req: Request, res: Response) => {
    const { ticket } = req.body;
    const pos = openPositions.find(p => p.ticket === ticket);
    if (!pos) return res.status(404).json({ success: false, error: 'Position ticket not found' });

    const targetAccount = mt5Accounts.find(a => a.id === pos.accountId) || mt5Accounts.find(isAccountVerifiedAndOnline);
    if (!targetAccount || !isAccountVerifiedAndOnline(targetAccount)) {
      return res.status(400).json({
        success: false,
        error: `No online ${brokerApiConfig.providerLabel} account connected to close position.`,
      });
    }

    const result = await closePositionViaProvider(brokerApiConfig, getActiveTickerAllApiKey(), targetAccount, pos);
    if (!result.ok) {
      const httpStatus = result.status && result.status >= 400 ? result.status : 400;
      return res.status(httpStatus).json({
        success: false,
        upstreamStatus: result.status,
        errorCode: result.errorCode,
        error: result.error,
      });
    }

    openPositions = openPositions.filter(p => p.ticket !== ticket);
    addLog({
      robotId: pos.robotId,
      level: 'execution',
      title: `Position Closed #${ticket}`,
      message: `Closed ${pos.symbol} via ${brokerApiConfig.providerLabel} on account #${targetAccount.login}.`,
    });

    res.json({ success: true, ticket });
  });

  app.post('/api/mt5/positions/close-all', async (req: Request, res: Response) => {
    const activeOnline = mt5Accounts.filter(
      a => isAccountVerifiedAndOnline(a) && a.accountType === userProfile.activeTradingMode
    );
    if (activeOnline.length === 0) {
      return res.status(400).json({
        success: false,
        error: `No online ${userProfile.activeTradingMode} cloud account connected to execute Close All.`,
      });
    }

    let closedCount = 0;
    const apiKey = getActiveTickerAllApiKey();
    for (const pos of [...openPositions]) {
      const acc = activeOnline.find(a => a.id === pos.accountId) || activeOnline[0];
      if (!acc) continue;
      const result = await closePositionViaProvider(brokerApiConfig, apiKey, acc, pos);
      if (result.ok) {
        closedCount += 1;
        openPositions = openPositions.filter(p => p.ticket !== pos.ticket);
      }
    }

    addLog({
      robotId: 'SYSTEM',
      level: 'alert',
      title: 'EMERGENCY: Close All Executed',
      message: `Closed ${closedCount} open position(s) via ${brokerApiConfig.providerLabel}.`,
    });

    res.json({ success: true, closedCount, terminalCount: activeOnline.length });
  });

  app.put('/api/mt5/positions/:ticket/modify', async (req: Request, res: Response) => {
    const ticket = parseInt(req.params.ticket, 10);
    const { sl, tp } = req.body;
    const pos = openPositions.find(p => p.ticket === ticket);
    if (!pos) return res.status(404).json({ success: false, error: 'Position ticket not found' });

    const targetAccount = mt5Accounts.find(a => a.id === pos.accountId) || mt5Accounts.find(isAccountVerifiedAndOnline);
    if (!targetAccount || !isAccountVerifiedAndOnline(targetAccount)) {
      return res.status(400).json({
        success: false,
        error: `No online ${brokerApiConfig.providerLabel} account connected to modify SL/TP.`,
      });
    }

    const nextSl = sl !== undefined ? Number(sl) : pos.sl;
    const nextTp = tp !== undefined ? Number(tp) : pos.tp;
    const result = await modifyPositionViaProvider(brokerApiConfig, getActiveTickerAllApiKey(), targetAccount, pos, nextSl, nextTp);
    if (!result.ok) {
      const httpStatus = result.status && result.status >= 400 ? result.status : 400;
      return res.status(httpStatus).json({
        success: false,
        upstreamStatus: result.status,
        errorCode: result.errorCode,
        error: result.error,
      });
    }

    pos.sl = nextSl;
    pos.tp = nextTp;
    addLog({
      robotId: pos.robotId,
      level: 'execution',
      title: `Modified SL/TP #${ticket}`,
      message: `Updated SL=${nextSl}, TP=${nextTp} via ${brokerApiConfig.providerLabel} on #${targetAccount.login}.`,
    });

    res.json({ success: true, position: pos });
  });

  // ==================== RISK CONTROLS ====================
  app.get('/api/mt5/risk', (req: Request, res: Response) => {
    res.json({ success: true, riskSettings });
  });

  app.put('/api/mt5/risk', (req: Request, res: Response) => {
    riskSettings = { ...riskSettings, ...req.body };
    res.json({ success: true, riskSettings });
  });

  app.post('/api/mt5/risk/reset-daily', (req: Request, res: Response) => {
    riskSettings.todayLoss = 0;
    riskSettings.todayProfit = 0;
    riskSettings.todayTrades = 0;
    riskSettings.consecutiveLosses = 0;
    riskSettings.isDailyLimitBreached = false;
    riskSettings.isDailyProfitReached = false;
    riskSettings.circuitBreakerActive = false;

    addLog({
      robotId: 'SYSTEM',
      level: 'info',
      title: 'Daily Risk Counters Reset',
      message: 'Daily drawdown and profit target counters reset manually by user.',
    });

    res.json({ success: true, riskSettings });
  });

  // ==================== REPORTS & ANALYTICS ====================
  app.get('/api/mt5/reports', (req: Request, res: Response) => {
    const mode = userProfile.activeTradingMode;
    const modeHistory = tradeHistory.filter(t => !t.accountType || t.accountType === mode);

    const totalTrades = modeHistory.length;
    const winningTrades = modeHistory.filter(t => t.profit > 0).length;
    const losingTrades = modeHistory.filter(t => t.profit < 0).length;
    const grossProfit = modeHistory.filter(t => t.profit > 0).reduce((sum, t) => sum + t.profit, 0);
    const grossLoss = Math.abs(modeHistory.filter(t => t.profit < 0).reduce((sum, t) => sum + t.profit, 0));
    const netProfit = Number((grossProfit - grossLoss).toFixed(2));
    const winRate = totalTrades > 0 ? Number(((winningTrades / totalTrades) * 100).toFixed(1)) : 0;
    const profitFactor = grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(2)) : grossProfit > 0 ? 9.99 : 0;
    const avgWin = winningTrades > 0 ? Number((grossProfit / winningTrades).toFixed(2)) : 0;
    const avgLoss = losingTrades > 0 ? Number((grossLoss / losingTrades).toFixed(2)) : 0;

    res.json({
      success: true,
      stats: {
        totalTrades,
        winningTrades,
        losingTrades,
        winRate,
        grossProfit: Number(grossProfit.toFixed(2)),
        grossLoss: Number(grossLoss.toFixed(2)),
        netProfit,
        profitFactor,
        maxDrawdownPercent: 0,
        avgWin,
        avgLoss,
        bestDayProfit: grossProfit > 0 ? Number(grossProfit.toFixed(2)) : 0,
        worstDayLoss: grossLoss > 0 ? -Number(grossLoss.toFixed(2)) : 0,
        avgRiskRewardRatio: avgLoss > 0 ? `1:${(avgWin / avgLoss).toFixed(2)}` : '0:0',
      },
      history: modeHistory,
    });
  });

  app.get('/api/mt5/reports/export-csv', (req: Request, res: Response) => {
    const mode = userProfile.activeTradingMode;
    const modeHistory = tradeHistory.filter(t => !t.accountType || t.accountType === mode);
    let csv = 'Ticket,Symbol,Type,Lots,OpenPrice,ClosePrice,SL,TP,Profit,OpenTime,CloseTime,Robot,ExitReason\n';
    modeHistory.forEach(t => {
      csv += `${t.ticket},${t.symbol},${t.type},${t.lots},${t.openPrice},${t.closePrice},${t.sl},${t.tp},${t.profit},${t.openTime},${t.closeTime},${t.robotId},${t.exitReason}\n`;
    });
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="spectre_trade_history.csv"');
    res.send(csv);
  });

  // ==================== LOGS ====================
  app.get('/api/mt5/logs', (req: Request, res: Response) => {
    res.json({ success: true, logs: robotLogs });
  });

  // ==================== AI CHART SCANNER (Gemini Vision) ====================
  app.post('/api/ai/chart-scanner', async (req: Request, res: Response) => {
    try {
      const { imageBase64, symbol, timeframe, robotStrategy } = req.body;
      const apiKey = process.env.GEMINI_API_KEY;

      if (!apiKey) {
        return res.status(400).json({
          success: false,
          error: 'GEMINI_API_KEY is not configured. Add your Gemini API key in Secrets to run live chart analysis.',
        });
      }

      if (!imageBase64) {
        return res.status(400).json({
          success: false,
          error: 'Please upload a candlestick chart screenshot to analyze.',
        });
      }

      const ai = new GoogleGenAI();
      const prompt = `You are the SPECTRE AI proprietary trading engine. Analyze this uploaded trading chart for ${symbol || 'the chart instrument'} on timeframe ${timeframe || 'M15'}.
Focus on:
1. Candle Range Theory (CRT) 4H / daily range high and low.
2. Liquidity sweeps (Asian session H/L or previous day H/L).
3. Fair Value Gaps (FVG) and Inverse FVGs.
4. EMA 9/21/50 momentum or Straddle breakout levels.
Return a clean JSON object with:
{
  "signal": "BUY" | "SELL" | "NEUTRAL",
  "confidence": number (1-100),
  "symbol": "${symbol || 'CHART'}",
  "timeframe": "${timeframe || 'M15'}",
  "strategy": "${robotStrategy || 'CRT SMART TRADER'}",
  "setup": string,
  "keyLevels": {
    "rangeHigh": string,
    "rangeLow": string,
    "sweepLevel": string,
    "entryPrice": string,
    "stopLoss": string,
    "takeProfit1": string,
    "takeProfit2": string
  },
  "marketStructure": string,
  "recommendation": string
}`;

      const mimeMatch = String(imageBase64).match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,/);
      const mimeType = mimeMatch ? mimeMatch[1] : 'image/png';
      const cleanBase64 = String(imageBase64).replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: [
          {
            inlineData: {
              mimeType,
              data: cleanBase64,
            },
          },
          prompt,
        ],
        config: {
          responseMimeType: 'application/json',
        },
      });

      const responseText = response.text || '{}';
      const parsed = JSON.parse(responseText);
      res.json({ success: true, analysis: parsed });
    } catch (err: any) {
      console.error('Error analyzing chart with Gemini:', err);
      res.status(500).json({
        success: false,
        error: err?.message || 'Failed to analyze chart image.',
      });
    }
  });

  const httpServer = http.createServer(app);

  // ==================== VITE MIDDLEWARE / STATIC ====================
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req: Request, res: Response) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  } else {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        ...(hmrDisabled ? { hmr: false } : {}),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[SPECTRE AI] Full-stack cloud engine running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('[SPECTRE AI FATAL] Failed to start server:', err);
});
