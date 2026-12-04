/**
 * SPECTRE AI TRADING - Core TypeScript Types
 */

export type UserTier = 'trial' | 'pro' | 'elite';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatarUrl: string;
  tier: UserTier;
  licenseKey: string;
  createdAt: string;
  isVerified: boolean;
  activeTradingMode: 'DEMO' | 'LIVE';
  liveTradingAuthorized: boolean;
}

export type ThemeMode = 'dark' | 'light';

export type AccentTheme = 'red' | 'orange' | 'cyan' | 'purple' | 'green' | 'gold';

export interface ThemeSettings {
  mode: ThemeMode;
  accent: AccentTheme;
  brightness: number; // 0.5 to 1.5
  hex: string;
  rgb: string;
  glow: string;
}

export type BrokerApiProvider = 'tickerall';
export type MTPlatform = 'mt5' | 'mt4';
export type TerminalType = 'MOBILE' | 'WEB' | 'CLIENT';

export interface BrokerApiConfig {
  provider: BrokerApiProvider;
  providerLabel: string;
  dashboardUrl: string;
  baseUrl: string;
  accountsEndpoint: string;
  sessionsEndpoint: string;
  positionsEndpoint: string;
  ordersEndpoint: string;
  authHeaderName: string;
  authPrefix: string;
  hasApiKey: boolean;
  hasEnvApiKey?: boolean;
  maskedApiKey?: string;
  demoOnlyTesting: boolean;
  lastSyncAt?: string;
  lastSyncStatus?: 'idle' | 'ok' | 'error';
  lastSyncMessage?: string;
}

export interface MobileReleaseConfig {
  apkDownloadUrl: string;
  githubRepoUrl: string;
  apkVersion: string;
  apkPopupEnabled: boolean;
  releaseNotes: string;
}

export interface PublicAppConfig {
  provider: BrokerApiProvider;
  providerLabel: string;
  dashboardUrl: string;
  hasApiKey: boolean;
  demoOnlyTesting: boolean;
  lastSyncAt?: string;
  lastSyncStatus?: 'idle' | 'ok' | 'error';
  lastSyncMessage?: string;
  mobileRelease: MobileReleaseConfig;
}

export type AccountStatus = 'connected' | 'disconnected' | 'connecting' | 'error';
export type AccountType = 'DEMO' | 'LIVE';

export interface MT5Account {
  id: string;
  externalAccountId?: string;
  provider?: BrokerApiProvider;
  platform?: MTPlatform;
  isDemo?: boolean;
  rawStatus?: string;
  hot?: boolean;
  name: string;
  broker: string;
  login: string;
  maskedPassword?: string;
  server: string;
  accountType: AccountType;
  currency: string;
  status: AccountStatus;
  balance: number;
  equity: number;
  margin: number;
  freeMargin: number;
  marginLevel: number;
  leverage: number;
  profit: number;
  lastHeartbeat: string;
  pingMs: number;
  terminalOnline: boolean;
  brokerVerified?: boolean;
  verificationStatus?: 'unverified' | 'verified' | 'mismatch';
  verificationError?: string;
}

export type RobotId = 'crt_ai' | 'straddle_ai' | 'ema_ai';

export interface RobotSettings {
  // Common Settings
  lotType: 'fixed' | 'risk_percent';
  fixedLot: number;
  riskPercent: number;
  maxOpenTrades: number;
  stopLossPoints: number;
  takeProfit1Points: number;
  takeProfit2Points?: number;
  takeProfit3Points?: number;
  breakEvenTriggerPoints: number;
  trailingStopDistancePoints: number;
  partialProfitPercent: number;
  tradeDirection: 'both' | 'buy_only' | 'sell_only';

  // CRT AI specific
  crtTimeframe?: '4H' | '1H';
  crtEntryTimeframe?: 'M15' | 'M5' | 'M1';
  crtDetectIFVG?: boolean;
  crtSweepThresholdPips?: number;

  // Straddle AI specific
  straddleMode?: 'traditional_breakout' | 'rejection_confirmed';
  pendingOrderDistancePoints?: number;
  m5RejectionConfirmation?: boolean;
  m1EntryConfirmation?: boolean;
  pendingOrderExpirationMinutes?: number;
  tradingSessionFilter?: 'all' | 'london' | 'new_york' | 'asian';
  maxSpreadPoints?: number;

  // EMA Trend Scalper specific
  emaFast?: number;
  emaMedium?: number;
  emaSlow?: number;
  rsiPeriod?: number;
  rsiThreshold?: number;
  atrFilterEnabled?: boolean;
  htfTrendFilter?: boolean;
}

export interface TradingRobot {
  id: RobotId;
  name: string;
  displayName: string;
  tagline: string;
  strategy: string;
  avatar: string;
  status: 'running' | 'paused' | 'stopped';
  assignedSymbols: string[];
  settings: RobotSettings;
  performance: {
    totalTrades: number;
    winningTrades: number;
    losingTrades: number;
    winRate: number;
    grossProfit: number;
    grossLoss: number;
    netProfit: number;
    profitFactor: number;
    maxDrawdownPercent: number;
    todayProfit: number;
    todayTrades: number;
  };
  lastSignal?: {
    symbol: string;
    type: 'BUY' | 'SELL';
    price: number;
    time: string;
    reason: string;
  };
}

export interface RiskManagementSettings {
  maxDailyLossAmount: number;
  maxDailyDrawdownPercent: number;
  maxDailyProfitTarget: number;
  maxDailyTrades: number;
  maxConsecutiveLosses: number;
  maxFloatingDrawdownPercent: number;
  closePositionsOnDailyLimit: boolean;
  closePositionsOnProfitTarget: boolean;
  brokerTimezone: string;
  dailyResetTime: string;
  todayLoss: number;
  todayProfit: number;
  todayTrades: number;
  consecutiveLosses: number;
  isDailyLimitBreached: boolean;
  isDailyProfitReached: boolean;
  circuitBreakerActive: boolean;
}

export interface Position {
  ticket: number;
  externalPositionId?: string;
  accountId?: string;
  accountType?: AccountType;
  symbol: string;
  type: 'BUY' | 'SELL';
  lots: number;
  openPrice: number;
  currentPrice: number;
  sl: number;
  tp: number;
  profit: number;
  swap: number;
  openTime: string;
  robotId: RobotId;
  magicNumber: number;
  comment: string;
  pips: number;
}

export interface PendingOrder {
  ticket: number;
  accountId?: string;
  symbol: string;
  type: 'BUY_STOP' | 'SELL_STOP' | 'BUY_LIMIT' | 'SELL_LIMIT';
  lots: number;
  price: number;
  sl: number;
  tp: number;
  expiration: string;
  robotId: RobotId;
  magicNumber: number;
}

export interface TradeRecord {
  ticket: number;
  accountId?: string;
  accountType?: AccountType;
  symbol: string;
  type: 'BUY' | 'SELL';
  lots: number;
  openPrice: number;
  closePrice: number;
  sl: number;
  tp: number;
  profit: number;
  pips: number;
  openTime: string;
  closeTime: string;
  robotId: RobotId;
  exitReason: 'TP' | 'SL' | 'MANUAL' | 'TRAILING_STOP' | 'BREAK_EVEN' | 'DAILY_TARGET' | 'CIRCUIT_BREAKER';
}

export interface RobotLogEntry {
  id: string;
  timestamp: string;
  robotId?: RobotId | 'SYSTEM';
  level: 'info' | 'signal' | 'execution' | 'alert' | 'error';
  title: string;
  message: string;
}

export interface MarketSymbol {
  symbol: string;
  displayName: string;
  category: 'Forex' | 'Crypto' | 'Indices' | 'Metals' | 'Synthetics';
  digits: number;
  pointSize: number;
  minLot: number;
  maxLot: number;
  lotStep: number;
  bid: number | null;
  ask: number | null;
  spread: number | null;
  enabled: boolean;
  fromBroker?: boolean;
}
