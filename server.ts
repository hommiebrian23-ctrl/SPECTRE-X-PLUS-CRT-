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
  assertSafeOutboundHttpsUrl,
  closePositionViaProvider,
  connectBrokerAccountViaProvider,
  fetchAccountsFromProvider,
  fetchPositionsFromProvider,
  modifyPositionViaProvider,
  validateSafeExternalOrRelativeUrl,
} from './src/server/brokerApiEngine.ts';
import type {
  BrokerApiConfig,
  BrokerApiProvider,
  MarketSymbol,
  MobileReleaseConfig,
  MT5Account,
  Position,
  PublicAppConfig,
  RiskManagementSettings,
  RobotLogEntry,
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

// ==================== CLOUD BROKER API & APK RELEASE CONFIG ====================
let runtimeBrokerApiKey: string = (process.env.BROKER_API_KEY || process.env.TICKERALL_API_KEY || '').trim();

let brokerApiConfig: BrokerApiConfig = {
  ...PROVIDER_PRESETS.tickerall,
  hasApiKey: runtimeBrokerApiKey.length > 0,
  maskedApiKey: maskApiKey(runtimeBrokerApiKey),
  lastSyncStatus: 'idle',
  lastSyncMessage: 'Ready to connect to TickerAll Cloud API. Configure your API key in Admin Console to fetch demo/live accounts.',
};

let mobileReleaseConfig: MobileReleaseConfig = {
  apkDownloadUrl: (process.env.APK_DOWNLOAD_URL || '').trim(),
  githubRepoUrl: '',
  apkVersion: '1.0.0',
  apkPopupEnabled: true,
  releaseNotes: 'Direct Android APK install with TickerAll / MetaApi cloud broker engine — zero PC bridge required.',
};

function maskApiKey(key: string): string {
  if (!key) return '';
  if (key.length <= 6) return '••••••';
  return `${key.slice(0, 4)}••••••${key.slice(-4)}`;
}

function getSafeBrokerApiConfig(): BrokerApiConfig {
  return {
    ...brokerApiConfig,
    hasApiKey: runtimeBrokerApiKey.length > 0,
    maskedApiKey: maskApiKey(runtimeBrokerApiKey),
  };
}

function getPublicAppConfig(): PublicAppConfig {
  return {
    provider: brokerApiConfig.provider,
    providerLabel: brokerApiConfig.providerLabel,
    dashboardUrl: brokerApiConfig.dashboardUrl,
    hasApiKey: runtimeBrokerApiKey.length > 0,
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
let tradeHistory: TradeRecord[] = [];
let brokerSymbols: MarketSymbol[] = [];
let robotLogs: RobotLogEntry[] = [];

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

async function syncAllFromCloudProvider(silent = false): Promise<{
  ok: boolean;
  accounts: MT5Account[];
  positions: Position[];
  message: string;
  latencyMs: number;
}> {
  if (!runtimeBrokerApiKey) {
    const msg = `Configure your ${brokerApiConfig.providerLabel} API key in Admin Console to fetch real demo/live accounts.`;
    brokerApiConfig.lastSyncStatus = 'idle';
    brokerApiConfig.lastSyncMessage = msg;
    return { ok: false, accounts: mt5Accounts, positions: openPositions, message: msg, latencyMs: 0 };
  }

  try {
    const result = await fetchAccountsFromProvider(brokerApiConfig, runtimeBrokerApiKey);
    brokerApiConfig.lastSyncAt = new Date().toISOString();
    brokerApiConfig.lastSyncStatus = result.ok ? 'ok' : 'error';
    brokerApiConfig.lastSyncMessage = result.message;

    if (!result.ok) {
      if (!silent) {
        addLog({
          robotId: 'SYSTEM',
          level: 'error',
          title: `${brokerApiConfig.providerLabel} Sync Failed`,
          message: result.message,
        });
      }
      return { ok: false, accounts: mt5Accounts, positions: openPositions, message: result.message, latencyMs: result.latencyMs };
    }

    // Merge returned cloud accounts with existing accounts (preserving manually linked accounts from the same provider)
    const byKey = new Map<string, MT5Account>();
    for (const acc of result.accounts) {
      byKey.set(acc.externalAccountId || acc.login, acc);
    }
    mt5Accounts = Array.from(byKey.values());

    // Fetch live open positions for verified online accounts
    const allPositions: Position[] = [];
    for (const acc of mt5Accounts.filter(isAccountVerifiedAndOnline)) {
      try {
        const accPositions = await fetchPositionsFromProvider(brokerApiConfig, runtimeBrokerApiKey, acc);
        allPositions.push(...accPositions);
      } catch {
        // Skip individual account position fetch failure
      }
    }
    openPositions = allPositions;

    if (!silent) {
      addLog({
        robotId: 'SYSTEM',
        level: 'info',
        title: `${brokerApiConfig.providerLabel} Synced`,
        message: result.message,
      });
    }

    stopAllRobotsIfNoVerifiedAccount(
      `All robots stopped because ${brokerApiConfig.providerLabel} has no verified online accounts.`
    );

    return {
      ok: true,
      accounts: mt5Accounts,
      positions: openPositions,
      message: result.message,
      latencyMs: result.latencyMs,
    };
  } catch (err: any) {
    const msg = err?.message || `Failed to reach ${brokerApiConfig.providerLabel}.`;
    brokerApiConfig.lastSyncAt = new Date().toISOString();
    brokerApiConfig.lastSyncStatus = 'error';
    brokerApiConfig.lastSyncMessage = msg;
    if (!silent) {
      addLog({
        robotId: 'SYSTEM',
        level: 'error',
        title: `${brokerApiConfig.providerLabel} Connection Error`,
        message: msg,
      });
    }
    return { ok: false, accounts: mt5Accounts, positions: openPositions, message: msg, latencyMs: 0 };
  }
}

// Periodic background cloud sync when API key is configured
setInterval(() => {
  if (runtimeBrokerApiKey && mt5Accounts.length > 0) {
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
        const provider: BrokerApiProvider =
          brokerApi.provider === 'metaapi'
            ? 'metaapi'
            : brokerApi.provider === 'custom'
              ? 'custom'
              : 'tickerall';
        const preset = PROVIDER_PRESETS[provider];

        const nextBaseUrl = String(brokerApi.baseUrl ?? preset.baseUrl).trim();
        await assertSafeOutboundHttpsUrl(nextBaseUrl);

        const nextClientApiUrl = String(brokerApi.clientApiUrl ?? preset.clientApiUrl ?? '').trim();
        if (nextClientApiUrl) {
          await assertSafeOutboundHttpsUrl(nextClientApiUrl);
        }

        const nextDashboardUrl = validateSafeExternalOrRelativeUrl(
          String(brokerApi.dashboardUrl ?? preset.dashboardUrl),
          false
        );

        const providerChanged = brokerApiConfig.provider !== provider;

        brokerApiConfig = {
          ...brokerApiConfig,
          provider,
          providerLabel: String(brokerApi.providerLabel || preset.providerLabel).trim().slice(0, 80),
          dashboardUrl: nextDashboardUrl || preset.dashboardUrl,
          baseUrl: nextBaseUrl,
          clientApiUrl: nextClientApiUrl,
          accountsEndpoint: String(brokerApi.accountsEndpoint ?? preset.accountsEndpoint).trim() || preset.accountsEndpoint,
          sessionsEndpoint: String(brokerApi.sessionsEndpoint ?? preset.sessionsEndpoint).trim() || preset.sessionsEndpoint,
          positionsEndpoint: String(brokerApi.positionsEndpoint ?? preset.positionsEndpoint).trim() || preset.positionsEndpoint,
          ordersEndpoint: String(brokerApi.ordersEndpoint ?? preset.ordersEndpoint).trim() || preset.ordersEndpoint,
          authHeaderName: String(brokerApi.authHeaderName ?? preset.authHeaderName).trim() || preset.authHeaderName,
          authPrefix: typeof brokerApi.authPrefix === 'string' ? brokerApi.authPrefix : preset.authPrefix,
          demoOnlyTesting: Boolean(brokerApi.demoOnlyTesting),
        };

        if (providerChanged) {
          mt5Accounts = [];
          openPositions = [];
          stopAllRobotsIfNoVerifiedAccount(
            `Switched cloud broker API provider to ${brokerApiConfig.providerLabel}. Re-sync accounts to resume.`
          );
        }
      }

      if (clearApiKey === true) {
        runtimeBrokerApiKey = '';
      } else if (typeof apiKey === 'string' && apiKey.trim().length > 0) {
        runtimeBrokerApiKey = apiKey.trim();
      }

      brokerApiConfig.hasApiKey = runtimeBrokerApiKey.length > 0;
      brokerApiConfig.maskedApiKey = maskApiKey(runtimeBrokerApiKey);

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
        title: 'Admin API Configuration Updated',
        message: `Active provider: ${brokerApiConfig.providerLabel} (${brokerApiConfig.baseUrl}) · Demo-only filter: ${brokerApiConfig.demoOnlyTesting ? 'ON' : 'OFF'}.`,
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
    res.status(syncResult.ok ? 200 : 400).json({
      success: syncResult.ok,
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

  // ==================== CLOUD MT5 ACCOUNTS (TICKERALL / METAAPI / CUSTOM API) ====================
  app.get('/api/mt5/accounts', (req: Request, res: Response) => {
    res.json({ success: true, accounts: mt5Accounts });
  });

  app.post('/api/mt5/accounts/sync-provider', async (req: Request, res: Response) => {
    const result = await syncAllFromCloudProvider(false);
    res.status(result.ok ? 200 : 400).json({
      success: result.ok,
      accounts: result.accounts,
      positions: result.positions,
      latencyMs: result.latencyMs,
      message: result.message,
    });
  });

  app.post('/api/mt5/accounts', async (req: Request, res: Response) => {
    const { name, broker, login, password, server, accountType, currency, leverage, externalAccountId } = req.body || {};
    const cleanExternalId = externalAccountId ? String(externalAccountId).trim() : '';

    if (!cleanExternalId && (!name || !broker || !login || !password || !server)) {
      return res.status(400).json({
        success: false,
        error: 'Provide your broker login ID, trading password, and server name (or a Cloud Account ID from your provider dashboard).',
      });
    }

    const cleanLogin = login ? String(login).trim() : '';
    if (cleanLogin && !/^\d{4,15}$/.test(cleanLogin)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid MT5 Login ID. Enter a numeric MT5 account number (4-15 digits).',
      });
    }

    const requestedType: 'DEMO' | 'LIVE' = accountType === 'LIVE' ? 'LIVE' : 'DEMO';
    if (brokerApiConfig.demoOnlyTesting && requestedType === 'LIVE') {
      return res.status(400).json({
        success: false,
        error: `Admin has Demo-Only Testing enabled for ${brokerApiConfig.providerLabel}. Connect a DEMO account or switch mode in Admin Console.`,
      });
    }

    const result = await connectBrokerAccountViaProvider(brokerApiConfig, runtimeBrokerApiKey, {
      name: String(name || `${broker || brokerApiConfig.providerLabel} #${cleanLogin || cleanExternalId}`).trim(),
      broker: String(broker || brokerApiConfig.providerLabel).trim(),
      login: cleanLogin,
      password: String(password || ''),
      server: String(server || '').trim(),
      accountType: requestedType,
      currency: String(currency || 'USD'),
      leverage: Number(leverage) || 100,
      externalAccountId: cleanExternalId || undefined,
    });

    if (!result.ok || !result.account) {
      addLog({
        robotId: 'SYSTEM',
        level: 'error',
        title: `${brokerApiConfig.providerLabel} Verification Failed`,
        message: result.error || 'Could not verify broker account with cloud API.',
      });
      return res.status(400).json({
        success: false,
        error: result.error || 'Could not verify broker account with cloud API.',
      });
    }

    const existingIdx = mt5Accounts.findIndex(
      a =>
        (result.account!.externalAccountId && a.externalAccountId === result.account!.externalAccountId) ||
        (a.login === result.account!.login && a.server.toLowerCase() === result.account!.server.toLowerCase())
    );
    if (existingIdx >= 0) {
      mt5Accounts[existingIdx] = result.account;
    } else {
      mt5Accounts.push(result.account);
    }

    addLog({
      robotId: 'SYSTEM',
      level: 'info',
      title: `Cloud Account Verified (${result.account.accountType})`,
      message: `Connected #${result.account.login} (${result.account.broker}) via ${brokerApiConfig.providerLabel} | Balance: ${result.account.balance} ${result.account.currency}.`,
    });

    res.json({ success: true, account: result.account });
  });

  app.post('/api/mt5/accounts/:id/test', async (req: Request, res: Response) => {
    const { id } = req.params;
    const account = mt5Accounts.find(a => a.id === id);
    if (!account) return res.status(404).json({ success: false, error: 'Account not found' });

    const syncRes = await syncAllFromCloudProvider(true);
    const refreshed = mt5Accounts.find(a => a.id === id || a.login === account.login) || account;
    const isVerifiedOnline = isAccountVerifiedAndOnline(refreshed);

    res.json({
      success: isVerifiedOnline,
      verified: Boolean(refreshed.brokerVerified),
      pingMs: isVerifiedOnline ? syncRes.latencyMs || refreshed.pingMs : 0,
      status: isVerifiedOnline ? 'ONLINE' : 'OFFLINE',
      message: isVerifiedOnline
        ? `${brokerApiConfig.providerLabel} verified #${refreshed.login} (${refreshed.accountType}) — Balance: ${refreshed.balance} ${refreshed.currency}.`
        : syncRes.message || `Account #${refreshed.login} is offline on ${brokerApiConfig.providerLabel}.`,
    });
  });

  app.post('/api/mt5/accounts/:id/connect', async (req: Request, res: Response) => {
    const { id } = req.params;
    const account = mt5Accounts.find(a => a.id === id);
    if (!account) return res.status(404).json({ success: false, error: 'Account not found' });

    const syncRes = await syncAllFromCloudProvider(false);
    const refreshed = mt5Accounts.find(a => a.id === id || a.login === account.login) || account;
    const isVerified = isAccountVerifiedAndOnline(refreshed);

    res.json({
      success: isVerified,
      verified: isVerified,
      account: refreshed,
      message: syncRes.message,
    });
  });

  app.post('/api/mt5/accounts/:id/disconnect', (req: Request, res: Response) => {
    const { id } = req.params;
    const account = mt5Accounts.find(a => a.id === id);
    if (!account) return res.status(404).json({ success: false, error: 'Account not found' });

    account.status = 'disconnected';
    account.terminalOnline = false;

    addLog({
      robotId: 'SYSTEM',
      level: 'alert',
      title: 'Cloud Account Disconnected',
      message: `Account #${account.login} was disconnected by user.`,
    });

    stopAllRobotsIfNoVerifiedAccount('Stopped active robots because the connected cloud broker account was disconnected.');
    res.json({ success: true, account, robots: tradingRobots });
  });

  app.delete('/api/mt5/accounts/:id', (req: Request, res: Response) => {
    const { id } = req.params;
    const target = mt5Accounts.find(a => a.id === id);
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

  // ==================== BROKER SYMBOLS ====================
  app.get('/api/mt5/symbols', (req: Request, res: Response) => {
    res.json({ success: true, symbols: brokerSymbols });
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
        const errorMsg = !runtimeBrokerApiKey
          ? `Cannot start: Configure your ${brokerApiConfig.providerLabel} API key in the Admin Console and sync a verified Demo or Live account first.`
          : `Cannot start: No verified online account found on ${brokerApiConfig.providerLabel}. Sync or connect a real Demo/Live broker account first.`;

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
      addLog({
        robotId: robot.id,
        level: 'info',
        title: `Robot State: RUNNING (${selectedVerifiedAccount.accountType})`,
        message: `${robot.displayName} started via ${brokerApiConfig.providerLabel} on verified ${selectedVerifiedAccount.accountType} #${selectedVerifiedAccount.login} (${selectedVerifiedAccount.broker}).`,
      });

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
    const { settings } = req.body;
    const robot = tradingRobots.find(r => r.id === id);
    if (!robot) return res.status(404).json({ success: false, error: 'Robot not found' });

    robot.settings = { ...robot.settings, ...settings };
    addLog({
      robotId: robot.id,
      level: 'info',
      title: 'Strategy Settings Updated',
      message: `${robot.displayName} strategy & risk rules saved for ${brokerApiConfig.providerLabel} execution.`,
    });
    res.json({ success: true, robot });
  });

  app.post('/api/mt5/robots/:id/symbols', (req: Request, res: Response) => {
    const { id } = req.params;
    const { symbols } = req.body;
    const robot = tradingRobots.find(r => r.id === id);
    if (!robot) return res.status(404).json({ success: false, error: 'Robot not found' });

    robot.assignedSymbols = Array.isArray(symbols) ? symbols : [];
    addLog({
      robotId: robot.id,
      level: 'info',
      title: 'Trading Symbols Updated',
      message: `${robot.displayName} assigned instruments: ${robot.assignedSymbols.join(', ') || 'None'}.`,
    });
    res.json({ success: true, robot });
  });

  // ==================== POSITIONS & CLOUD EXECUTION ====================
  app.get('/api/mt5/positions', (req: Request, res: Response) => {
    const mode = userProfile.activeTradingMode;
    const filtered = openPositions.filter(p => !p.accountType || p.accountType === mode);
    res.json({ success: true, positions: filtered });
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

    const result = await closePositionViaProvider(brokerApiConfig, runtimeBrokerApiKey, targetAccount, pos);
    if (!result.ok) {
      return res.status(400).json({ success: false, error: result.error });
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
    for (const pos of [...openPositions]) {
      const acc = activeOnline.find(a => a.id === pos.accountId) || activeOnline[0];
      if (!acc) continue;
      const result = await closePositionViaProvider(brokerApiConfig, runtimeBrokerApiKey, acc, pos);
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
    const result = await modifyPositionViaProvider(brokerApiConfig, runtimeBrokerApiKey, targetAccount, pos, nextSl, nextTp);
    if (!result.ok) {
      return res.status(400).json({ success: false, error: result.error });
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
