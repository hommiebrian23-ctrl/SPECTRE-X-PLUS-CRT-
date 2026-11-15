import express from 'express';
import type { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { generateMQL5SourceCode } from './src/services/mql5Code.ts';
import type { 
  UserProfile, 
  MT5Account, 
  TradingRobot, 
  Position, 
  TradeRecord, 
  RiskManagementSettings, 
  RobotLogEntry,
  BridgeCommand,
  MarketSymbol
} from './src/types/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

// ==================== REAL ACCOUNT & TERMINAL STATE (NO SIMULATED DATA) ====================
let userProfile: UserProfile = {
  id: 'usr-spectre-001',
  name: 'Trader',
  email: 'trader@spectre-ai.com',
  avatarUrl: '/assets/aistudio/image_20261024-170351__9325d73b.png',
  tier: 'pro',
  licenseKey: 'SPECTRE-PRO-8899-XPLUS-KEY',
  createdAt: new Date().toISOString(),
  isVerified: true,
  activeTradingMode: 'DEMO',
  liveTradingAuthorized: false,
};

// Accounts registered by the user; balances/equity/positions come strictly from real MT5 EA heartbeats
let mt5Accounts: MT5Account[] = [];
let openPositions: Position[] = [];
let tradeHistory: TradeRecord[] = [];
let brokerSymbols: MarketSymbol[] = [];
let robotLogs: RobotLogEntry[] = [];
let pendingBridgeCommands: BridgeCommand[] = [];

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
  }
];

let riskSettings: RiskManagementSettings = {
  maxDailyLossAmount: 750.00,
  maxDailyDrawdownPercent: 4.0,
  maxDailyProfitTarget: 1200.00,
  maxDailyTrades: 10,
  maxConsecutiveLosses: 3,
  maxFloatingDrawdownPercent: 5.0,
  closePositionsOnDailyLimit: true,
  closePositionsOnProfitTarget: false,
  brokerTimezone: 'GMT+2 (Server Time)',
  dailyResetTime: '00:00 Server Time',
  todayLoss: 0.00,
  todayProfit: 0.00,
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

function enqueueStrategySyncForConnectedTerminals() {
  const activeTerminals = mt5Accounts.filter(a => a.terminalOnline);
  const configPayload = {
    robots: tradingRobots.reduce((acc, r) => {
      acc[r.id] = {
        status: r.status,
        assignedSymbols: r.assignedSymbols,
        settings: r.settings,
      };
      return acc;
    }, {} as Record<string, any>),
    riskSettings,
  };

  for (const acc of activeTerminals) {
    pendingBridgeCommands.push({
      id: `cmd-${Date.now()}-${acc.login}`,
      accountId: acc.id,
      login: acc.login,
      command: 'SYNC_STRATEGIES',
      params: configPayload,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
    });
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
    const profitFactor = grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(2)) : (grossProfit > 0 ? 9.99 : 0);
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
      }
    };
  });
}

function isHeartbeatFresh(acc: MT5Account): boolean {
  if (!acc.lastHeartbeat) return false;
  const ageMs = Date.now() - new Date(acc.lastHeartbeat).getTime();
  return Number.isFinite(ageMs) && ageMs >= 0 && ageMs <= 20000;
}

function isAccountVerifiedAndOnline(acc: MT5Account): boolean {
  return (
    acc.status === 'connected' &&
    acc.terminalOnline === true &&
    acc.brokerVerified === true &&
    isHeartbeatFresh(acc)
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

// Mark stale terminals offline if no real heartbeat arrived within 20 seconds
setInterval(() => {
  for (const acc of mt5Accounts) {
    if (acc.terminalOnline && acc.lastHeartbeat && !isHeartbeatFresh(acc)) {
      acc.terminalOnline = false;
      acc.status = 'disconnected';
      addLog({
        robotId: 'SYSTEM',
        level: 'alert',
        title: 'MT5 Terminal Offline',
        message: `No heartbeat received from MT5 Login #${acc.login} (${acc.broker}) for >20s.`,
      });
    }
  }
  stopAllRobotsIfNoVerifiedAccount('All robots stopped because no verified Demo or Live MT5 broker terminal is online.');
}, 5000);

async function startServer() {
  const app = express();
  const PORT = parseInt(process.env.PORT || '3000', 10);

  app.use(express.json({ limit: '15mb' }));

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

  // ==================== MT5 ACCOUNTS CRUD (REAL BROKER LOGINS ONLY) ====================
  app.get('/api/mt5/accounts', (req: Request, res: Response) => {
    res.json({ success: true, accounts: mt5Accounts });
  });

  app.post('/api/mt5/accounts', (req: Request, res: Response) => {
    const { name, broker, login, password, server, accountType, currency, leverage } = req.body;
    if (!name || !broker || !login || !password || !server) {
      return res.status(400).json({ success: false, error: 'All broker details (name, broker, MT5 login ID, trading password, and server) are required.' });
    }

    const cleanLogin = String(login).trim();
    if (!/^\d{4,15}$/.test(cleanLogin)) {
      return res.status(400).json({ success: false, error: 'Invalid MT5 Login ID. Enter your numeric broker MT5 account number (4-15 digits).' });
    }

    const existing = mt5Accounts.find(a => a.login === cleanLogin && a.server.toLowerCase() === String(server).trim().toLowerCase());
    if (existing) {
      return res.status(400).json({ success: false, error: `Account #${cleanLogin} on ${server} is already registered.` });
    }

    // Do NOT fabricate balances or fake online status. Wait for real MT5 EA terminal heartbeat to verify true broker data.
    const newAccount: MT5Account = {
      id: `acc-${Date.now()}`,
      name: String(name).trim(),
      broker: String(broker).trim(),
      login: cleanLogin,
      maskedPassword: '••••••••••',
      server: String(server).trim(),
      accountType: accountType === 'LIVE' ? 'LIVE' : 'DEMO',
      currency: currency || 'USD',
      status: 'disconnected',
      balance: 0,
      equity: 0,
      margin: 0,
      freeMargin: 0,
      marginLevel: 0,
      leverage: Number(leverage) || 0,
      profit: 0,
      lastHeartbeat: '',
      pingMs: 0,
      terminalOnline: false,
      brokerVerified: false,
      verificationStatus: 'unverified',
      verificationError: 'Awaiting live MT5 EA bridge handshake to verify broker account details.',
    };

    mt5Accounts.push(newAccount);

    addLog({
      robotId: 'SYSTEM',
      level: 'info',
      title: 'MT5 Broker Login Added (Unverified)',
      message: `Registered ${newAccount.accountType} account #${newAccount.login} (${newAccount.broker} · ${newAccount.server}). Connect Spectre_Bridge_EA.mq5 to verify real broker data.`
    });

    res.json({ success: true, account: newAccount });
  });

  app.post('/api/mt5/accounts/:id/test', (req: Request, res: Response) => {
    const { id } = req.params;
    const account = mt5Accounts.find(a => a.id === id);
    if (!account) return res.status(404).json({ success: false, error: 'Account not found' });

    const isVerifiedOnline = isAccountVerifiedAndOnline(account);
    const ageMs = account.lastHeartbeat ? Date.now() - new Date(account.lastHeartbeat).getTime() : Infinity;

    res.json({
      success: isVerifiedOnline,
      verified: Boolean(account.brokerVerified),
      pingMs: isVerifiedOnline ? account.pingMs : 0,
      status: isVerifiedOnline ? 'ONLINE' : (account.verificationStatus === 'mismatch' ? 'MISMATCH' : 'OFFLINE'),
      message: isVerifiedOnline
        ? `MT5 Terminal #${account.login} VERIFIED & ONLINE (Last heartbeat ${Math.round(ageMs / 1000)}s ago).`
        : account.verificationStatus === 'mismatch'
          ? (account.verificationError || `Account #${account.login} broker details do not match live MT5 terminal.`)
          : `MT5 Terminal #${account.login} is OFFLINE / UNVERIFIED. Attach Spectre_Bridge_EA.mq5 to MT5 Desktop/VPS for login #${account.login} on ${account.server}.`
    });
  });

  app.post('/api/mt5/accounts/:id/connect', (req: Request, res: Response) => {
    const { id } = req.params;
    const account = mt5Accounts.find(a => a.id === id);
    if (!account) return res.status(404).json({ success: false, error: 'Account not found' });

    if (account.verificationStatus === 'mismatch') {
      return res.status(400).json({
        success: false,
        error: account.verificationError || 'Broker details mismatch. Delete and re-register with exact MT5 login, server, and account type.',
        account,
      });
    }

    const isVerifiedFresh = Boolean(account.brokerVerified && isHeartbeatFresh(account));
    account.status = isVerifiedFresh ? 'connected' : 'connecting';
    account.terminalOnline = isVerifiedFresh;

    addLog({
      robotId: 'SYSTEM',
      level: isVerifiedFresh ? 'info' : 'alert',
      title: isVerifiedFresh ? 'MT5 Terminal Verified & Connected' : 'Awaiting MT5 EA Handshake',
      message: isVerifiedFresh
        ? `Account #${account.login} (${account.broker}) verified and active.`
        : `Waiting for Spectre_Bridge_EA.mq5 heartbeat from MT5 Login #${account.login} (${account.server}) to verify real broker data.`
    });

    res.json({ success: true, verified: isVerifiedFresh, account });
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
      title: 'MT5 Terminal Disconnected',
      message: `Account #${account.login} was disconnected by user.`
    });

    stopAllRobotsIfNoVerifiedAccount('Stopped active robots because the connected MT5 broker account was disconnected.');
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
        title: 'MT5 Account Removed',
        message: `Removed account #${target.login} (${target.broker}).`
      });
      stopAllRobotsIfNoVerifiedAccount('Stopped active robots because the verified MT5 broker account was removed.');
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
    const { status } = req.body; // 'running' | 'paused' | 'stopped'
    const robot = tradingRobots.find(r => r.id === id);
    if (!robot) return res.status(404).json({ success: false, error: 'Robot not found' });

    if (status === 'running') {
      const verifiedConnected = mt5Accounts.filter(isAccountVerifiedAndOnline);

      if (verifiedConnected.length === 0) {
        robot.status = 'stopped';
        const mismatchAcc = mt5Accounts.find(a => a.verificationStatus === 'mismatch');
        const unverifiedAcc = mt5Accounts[0];
        const errorMsg = mismatchAcc
          ? (mismatchAcc.verificationError || `Broker details mismatch on #${mismatchAcc.login}. Verify login, server, and account type.`)
          : unverifiedAcc
            ? `Cannot start: MT5 account #${unverifiedAcc.login} (${unverifiedAcc.server}) is not connected & verified by live broker telemetry yet.`
            : 'Cannot start: Connect and verify a real Demo or Live MT5 broker account before starting trading robots.';

        addLog({
          robotId: robot.id,
          level: 'error',
          title: 'Start Blocked (Account Not Verified)',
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

      // Ensure activeTradingMode aligns if user only connected a verified LIVE or DEMO account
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
        message: `${robot.displayName} started on verified ${selectedVerifiedAccount.accountType} account #${selectedVerifiedAccount.login} (${selectedVerifiedAccount.broker}).`
      });

      enqueueStrategySyncForConnectedTerminals();
      return res.json({ success: true, robot, verifiedAccount: selectedVerifiedAccount, activeTradingMode: userProfile.activeTradingMode });
    }

    robot.status = status === 'paused' ? 'paused' : 'stopped';

    addLog({
      robotId: robot.id,
      level: 'alert',
      title: `Robot State: ${robot.status.toUpperCase()}`,
      message: `${robot.displayName} set to ${robot.status.toUpperCase()}. Strategy configuration queued for MT5 EA.`
    });

    enqueueStrategySyncForConnectedTerminals();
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
      message: `${robot.displayName} strategy & risk rules updated and queued for MT5 EA.`
    });

    enqueueStrategySyncForConnectedTerminals();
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
      message: `${robot.displayName} assigned instruments: ${robot.assignedSymbols.join(', ') || 'None'}.`
    });
    enqueueStrategySyncForConnectedTerminals();
    res.json({ success: true, robot });
  });

  // ==================== POSITIONS & REAL MT5 EXECUTION ====================
  app.get('/api/mt5/positions', (req: Request, res: Response) => {
    const mode = userProfile.activeTradingMode;
    const filtered = openPositions.filter(p => !p.accountType || p.accountType === mode);
    res.json({ success: true, positions: filtered });
  });

  app.post('/api/mt5/positions/close', (req: Request, res: Response) => {
    const { ticket } = req.body;
    const pos = openPositions.find(p => p.ticket === ticket);
    if (!pos) return res.status(404).json({ success: false, error: 'Position ticket not found' });

    const targetAccount = mt5Accounts.find(a => a.id === pos.accountId) || mt5Accounts.find(a => a.terminalOnline);
    if (!targetAccount || !targetAccount.terminalOnline) {
      return res.status(400).json({
        success: false,
        error: 'No online MT5 desktop EA connected to execute close order.'
      });
    }

    pendingBridgeCommands.push({
      id: `cmd-${Date.now()}`,
      accountId: targetAccount.id,
      login: targetAccount.login,
      command: 'CLOSE_TRADE',
      params: { ticket },
      status: 'PENDING',
      createdAt: new Date().toISOString(),
    });

    addLog({
      robotId: pos.robotId,
      level: 'execution',
      title: `Close Command Queued #${ticket}`,
      message: `Dispatched CLOSE_TRADE for #${ticket} (${pos.symbol}) to MT5 Login #${targetAccount.login}. Awaiting MT5 execution confirmation.`
    });

    res.json({ success: true, queued: true, ticket });
  });

  app.post('/api/mt5/positions/close-all', (req: Request, res: Response) => {
    const activeOnline = mt5Accounts.filter(a => a.terminalOnline && a.accountType === userProfile.activeTradingMode);
    if (activeOnline.length === 0) {
      return res.status(400).json({
        success: false,
        error: `No online ${userProfile.activeTradingMode} MT5 terminal connected to execute Close All.`
      });
    }

    for (const acc of activeOnline) {
      pendingBridgeCommands.push({
        id: `cmd-${Date.now()}-${acc.login}`,
        accountId: acc.id,
        login: acc.login,
        command: 'CLOSE_ALL',
        params: {},
        status: 'PENDING',
        createdAt: new Date().toISOString(),
      });
    }

    addLog({
      robotId: 'SYSTEM',
      level: 'alert',
      title: 'EMERGENCY: Close All Queued',
      message: `Dispatched CLOSE_ALL directive to ${activeOnline.length} online ${userProfile.activeTradingMode} MT5 terminal(s).`
    });

    res.json({ success: true, queued: true, terminalCount: activeOnline.length });
  });

  app.put('/api/mt5/positions/:ticket/modify', (req: Request, res: Response) => {
    const ticket = parseInt(req.params.ticket, 10);
    const { sl, tp } = req.body;
    const pos = openPositions.find(p => p.ticket === ticket);
    if (!pos) return res.status(404).json({ success: false, error: 'Position ticket not found' });

    const targetAccount = mt5Accounts.find(a => a.id === pos.accountId) || mt5Accounts.find(a => a.terminalOnline);
    if (!targetAccount || !targetAccount.terminalOnline) {
      return res.status(400).json({
        success: false,
        error: 'No online MT5 desktop EA connected to modify SL/TP.'
      });
    }

    pendingBridgeCommands.push({
      id: `cmd-${Date.now()}`,
      accountId: targetAccount.id,
      login: targetAccount.login,
      command: 'MODIFY_POSITION',
      params: { ticket, sl: sl !== undefined ? Number(sl) : pos.sl, tp: tp !== undefined ? Number(tp) : pos.tp },
      status: 'PENDING',
      createdAt: new Date().toISOString(),
    });

    addLog({
      robotId: pos.robotId,
      level: 'execution',
      title: `Modify SL/TP Queued #${ticket}`,
      message: `Dispatched SL=${sl ?? pos.sl}, TP=${tp ?? pos.tp} to MT5 Login #${targetAccount.login}.`
    });

    res.json({ success: true, queued: true, position: pos });
  });

  // ==================== RISK CONTROLS ====================
  app.get('/api/mt5/risk', (req: Request, res: Response) => {
    res.json({ success: true, riskSettings });
  });

  app.put('/api/mt5/risk', (req: Request, res: Response) => {
    riskSettings = { ...riskSettings, ...req.body };
    enqueueStrategySyncForConnectedTerminals();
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
      message: 'Daily drawdown and profit target counters reset manually by user.'
    });

    enqueueStrategySyncForConnectedTerminals();
    res.json({ success: true, riskSettings });
  });

  // ==================== REPORTS & ANALYTICS (REAL HISTORY ONLY) ====================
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
    const profitFactor = grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(2)) : (grossProfit > 0 ? 9.99 : 0);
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

  // ==================== MQL5 DESKTOP EA BRIDGE ENDPOINTS ====================
  app.get('/api/mt5/bridge/download-ea', (req: Request, res: Response) => {
    const hostUrl = process.env.APP_URL || `http://${req.headers.host || 'localhost:3000'}`;
    const firstAcc = mt5Accounts[0];
    const code = generateMQL5SourceCode(hostUrl, firstAcc?.id || '', userProfile.licenseKey);
    res.setHeader('Content-Type', 'text/plain');
    res.setHeader('Content-Disposition', 'attachment; filename="Spectre_Bridge_EA.mq5"');
    res.send(code);
  });

  app.get('/api/mt5/bridge/config', (req: Request, res: Response) => {
    const robotMap = tradingRobots.reduce((acc, r) => {
      acc[r.id] = {
        status: r.status,
        assignedSymbols: r.assignedSymbols,
        settings: r.settings,
      };
      return acc;
    }, {} as Record<string, any>);

    res.json({
      success: true,
      ...robotMap,
      riskSettings,
    });
  });

  app.post('/api/mt5/bridge/heartbeat', (req: Request, res: Response) => {
    const headerKey = req.headers['x-spectre-key'];
    if (headerKey && String(headerKey).trim() !== userProfile.licenseKey) {
      return res.status(401).json({ success: false, verified: false, error: 'Invalid Spectre license key in MT5 bridge request.' });
    }

    const {
      login,
      broker,
      server,
      currency,
      accountType,
      balance,
      equity,
      margin,
      freeMargin,
      profit,
      leverage,
      positions,
      symbols,
      closedDeals,
    } = req.body;

    const cleanLogin = login !== undefined && login !== null ? String(login).trim() : '';
    const cleanBroker = broker ? String(broker).trim() : '';
    const cleanServer = server ? String(server).trim() : '';
    const normalizedType = accountType === 'LIVE' || accountType === 'DEMO' ? accountType : null;
    const numBalance = Number(balance);
    const numEquity = Number(equity);

    if (
      !/^\d{4,15}$/.test(cleanLogin) ||
      !cleanBroker ||
      !cleanServer ||
      !normalizedType ||
      !Number.isFinite(numBalance) ||
      numBalance < 0 ||
      !Number.isFinite(numEquity) ||
      numEquity < 0
    ) {
      return res.status(400).json({
        success: false,
        verified: false,
        error: 'Incomplete or invalid MT5 broker telemetry (valid numeric login, broker, server, DEMO/LIVE accountType, balance, and equity are required).'
      });
    }

    let acc = mt5Accounts.find(a => a.login === cleanLogin);

    // If the user hasn't manually added this login yet, auto-register the real MT5 terminal as verified
    if (!acc) {
      acc = {
        id: `acc-${Date.now()}`,
        name: `${cleanBroker} #${cleanLogin}`,
        broker: cleanBroker,
        login: cleanLogin,
        server: cleanServer,
        accountType: normalizedType,
        currency: currency || 'USD',
        status: 'connected',
        balance: numBalance,
        equity: numEquity,
        margin: Number(margin) || 0,
        freeMargin: Number(freeMargin) || 0,
        marginLevel: 0,
        leverage: Number(leverage) || 100,
        profit: Number(profit) || 0,
        lastHeartbeat: new Date().toISOString(),
        pingMs: 1,
        terminalOnline: true,
        brokerVerified: true,
        verificationStatus: 'verified',
      };
      acc.marginLevel = acc.margin > 0 ? Number(((acc.equity / acc.margin) * 100).toFixed(2)) : 0;
      mt5Accounts.push(acc);
      addLog({
        robotId: 'SYSTEM',
        level: 'info',
        title: `Live MT5 Terminal Verified (#${cleanLogin})`,
        message: `Verified ${acc.accountType} terminal: ${acc.broker} (${acc.server}) | Balance: ${acc.balance} ${acc.currency}.`,
      });
    } else {
      // Strictly verify registered account details against real MT5 terminal telemetry
      const regServer = acc.server.trim().toLowerCase();
      const liveServer = cleanServer.toLowerCase();
      const regBroker = acc.broker.trim().toLowerCase();
      const liveBroker = cleanBroker.toLowerCase();

      const serverMatches = regServer === liveServer;
      const typeMatches = acc.accountType === normalizedType;
      const brokerMatches = liveBroker.includes(regBroker) || regBroker.includes(liveBroker);

      if (!serverMatches || !typeMatches || !brokerMatches) {
        const reasons: string[] = [];
        if (!serverMatches) reasons.push(`server "${acc.server}" != "${cleanServer}"`);
        if (!typeMatches) reasons.push(`type "${acc.accountType}" != "${normalizedType}"`);
        if (!brokerMatches) reasons.push(`broker "${acc.broker}" != "${cleanBroker}"`);

        acc.brokerVerified = false;
        acc.verificationStatus = 'mismatch';
        acc.verificationError = `Broker data mismatch on #${cleanLogin}: ${reasons.join(', ')}.`;
        acc.terminalOnline = false;
        acc.status = 'error';

        addLog({
          robotId: 'SYSTEM',
          level: 'error',
          title: `Broker Verification Failed (#${cleanLogin})`,
          message: acc.verificationError,
        });
        stopAllRobotsIfNoVerifiedAccount('Stopped robots after broker account verification mismatch.');

        return res.status(403).json({
          success: false,
          verified: false,
          error: acc.verificationError,
        });
      }

      const wasOfflineOrUnverified = !acc.terminalOnline || !acc.brokerVerified;
      acc.broker = cleanBroker;
      acc.server = cleanServer;
      if (currency) acc.currency = currency;
      acc.accountType = normalizedType;
      acc.balance = numBalance;
      acc.equity = numEquity;
      if (margin !== undefined) acc.margin = Number(margin) || 0;
      if (freeMargin !== undefined) acc.freeMargin = Number(freeMargin) || 0;
      if (profit !== undefined) acc.profit = Number(profit) || 0;
      if (leverage !== undefined) acc.leverage = Number(leverage) || acc.leverage;
      acc.marginLevel = acc.margin > 0 ? Number(((acc.equity / acc.margin) * 100).toFixed(2)) : 0;
      acc.lastHeartbeat = new Date().toISOString();
      acc.terminalOnline = true;
      acc.brokerVerified = true;
      acc.verificationStatus = 'verified';
      acc.verificationError = undefined;
      acc.status = 'connected';

      if (wasOfflineOrUnverified) {
        addLog({
          robotId: 'SYSTEM',
          level: 'info',
          title: `MT5 Terminal Verified & Online (#${cleanLogin})`,
          message: `Verified real ${acc.accountType} balance: ${acc.balance} ${acc.currency} | Equity: ${acc.equity} ${acc.currency}.`,
        });
      }
    }

    // Replace open positions for this account with the real snapshot from MT5
    if (Array.isArray(positions)) {
      const otherAccountPositions = openPositions.filter(p => p.accountId !== acc!.id);
      const syncedPositions: Position[] = positions.map((p: any) => ({
        ticket: Number(p.ticket),
        accountId: acc!.id,
        accountType: acc!.accountType,
        symbol: String(p.symbol),
        type: p.type === 'SELL' ? 'SELL' : 'BUY',
        lots: Number(p.lots),
        openPrice: Number(p.openPrice),
        currentPrice: Number(p.currentPrice),
        sl: Number(p.sl) || 0,
        tp: Number(p.tp) || 0,
        profit: Number(p.profit) || 0,
        swap: Number(p.swap) || 0,
        openTime: p.openTime || new Date().toISOString(),
        robotId: p.robotId || 'crt_ai',
        magicNumber: Number(p.magicNumber) || 888101,
        comment: p.comment || '',
        pips: Number(p.pips) || 0,
      }));
      openPositions = [...otherAccountPositions, ...syncedPositions];
    }

    // Sync real MarketWatch symbols & quotes from the connected broker
    if (Array.isArray(symbols) && symbols.length > 0) {
      brokerSymbols = symbols.map((s: any) => ({
        symbol: String(s.symbol),
        displayName: String(s.symbol),
        category: s.symbol.includes('BTC') || s.symbol.includes('ETH')
          ? 'Crypto'
          : s.symbol.includes('XAU') || s.symbol.includes('XAG')
            ? 'Metals'
            : s.symbol.includes('US30') || s.symbol.includes('NAS') || s.symbol.includes('GER') || s.symbol.includes('SPX')
              ? 'Indices'
              : s.symbol.toLowerCase().includes('vol') || s.symbol.toLowerCase().includes('crash') || s.symbol.toLowerCase().includes('boom')
                ? 'Synthetics'
                : 'Forex',
        digits: Number(s.digits) || 5,
        pointSize: Number(s.pointSize) || 0.00001,
        minLot: Number(s.minLot) || 0.01,
        maxLot: Number(s.maxLot) || 100,
        lotStep: Number(s.lotStep) || 0.01,
        bid: s.bid !== undefined ? Number(s.bid) : null,
        ask: s.ask !== undefined ? Number(s.ask) : null,
        spread: s.spread !== undefined ? Number(s.spread) : null,
        enabled: true,
        fromBroker: true,
      }));
    }

    // Record any real closed deals reported by MT5
    if (Array.isArray(closedDeals) && closedDeals.length > 0) {
      for (const deal of closedDeals) {
        if (!tradeHistory.some(t => t.ticket === Number(deal.ticket))) {
          const rec: TradeRecord = {
            ticket: Number(deal.ticket),
            accountId: acc.id,
            accountType: acc.accountType,
            symbol: String(deal.symbol),
            type: deal.type === 'SELL' ? 'SELL' : 'BUY',
            lots: Number(deal.lots),
            openPrice: Number(deal.openPrice),
            closePrice: Number(deal.closePrice),
            sl: Number(deal.sl) || 0,
            tp: Number(deal.tp) || 0,
            profit: Number(deal.profit) || 0,
            pips: Number(deal.pips) || 0,
            openTime: deal.openTime || new Date().toISOString(),
            closeTime: deal.closeTime || new Date().toISOString(),
            robotId: deal.robotId || 'crt_ai',
            exitReason: deal.exitReason || 'MANUAL',
          };
          tradeHistory.unshift(rec);
          if (rec.profit >= 0) riskSettings.todayProfit = Number((riskSettings.todayProfit + rec.profit).toFixed(2));
          else riskSettings.todayLoss = Number((riskSettings.todayLoss + Math.abs(rec.profit)).toFixed(2));
          riskSettings.todayTrades += 1;
        }
      }
      recomputeRobotPerformance(userProfile.activeTradingMode);
    }

    res.json({ success: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/mt5/bridge/poll-commands', (req: Request, res: Response) => {
    const login = req.query.login ? String(req.query.login) : undefined;
    const idx = login
      ? pendingBridgeCommands.findIndex(c => !c.login || c.login === login)
      : 0;

    if (idx >= 0 && pendingBridgeCommands[idx]) {
      const [nextCmd] = pendingBridgeCommands.splice(idx, 1);
      res.json(nextCmd);
    } else {
      res.json({ command: 'NONE' });
    }
  });

  app.post('/api/mt5/bridge/report-execution', (req: Request, res: Response) => {
    const { login, command, success, retcode, message } = req.body;
    addLog({
      robotId: 'SYSTEM',
      level: success ? 'execution' : 'error',
      title: `MT5 Execution: ${command}${login ? ` (#${login})` : ''}`,
      message: `Retcode: ${retcode} | Status: ${success ? 'EXECUTED' : 'REJECTED'} | ${message || ''}`
    });
    res.json({ success: true });
  });

  // ==================== AI CHART SCANNER (Gemini Vision) ====================
  app.post('/api/ai/chart-scanner', async (req: Request, res: Response) => {
    try {
      const { imageBase64, symbol, timeframe, robotStrategy } = req.body;
      const apiKey = process.env.GEMINI_API_KEY;

      if (!apiKey) {
        return res.status(400).json({
          success: false,
          error: 'GEMINI_API_KEY is not configured. Add your Gemini API key in Secrets to run live chart analysis.'
        });
      }

      if (!imageBase64) {
        return res.status(400).json({
          success: false,
          error: 'Please upload a candlestick chart screenshot to analyze.'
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
              data: cleanBase64
            }
          },
          prompt
        ],
        config: {
          responseMimeType: 'application/json',
        }
      });

      const responseText = response.text || '{}';
      const parsed = JSON.parse(responseText);
      res.json({ success: true, analysis: parsed });
    } catch (err: any) {
      console.error('Error analyzing chart with Gemini:', err);
      res.status(500).json({
        success: false,
        error: err?.message || 'Failed to analyze chart image.'
      });
    }
  });

  // ==================== VITE MIDDLEWARE / STATIC ====================
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req: Request, res: Response) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[SPECTRE AI] Full-stack engine running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('[SPECTRE AI FATAL] Failed to start server:', err);
});
