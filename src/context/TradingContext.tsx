import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import type {
  UserProfile,
  MT5Account,
  TradingRobot,
  Position,
  PendingOrder,
  TradeRecord,
  RiskManagementSettings,
  RobotLogEntry,
  ExecutionDebugEvent,
  AccentTheme,
  ThemeMode,
  ThemeSettings,
  RobotId,
  MarketSymbol,
  PublicAppConfig,
  MTPlatform,
} from '../types/index.ts';

export const THEME_CONFIGS: Record<AccentTheme, { hex: string; rgb: string; glow: string; name: string }> = {
  red: { hex: '#F20D16', rgb: '242, 13, 22', glow: 'rgba(242, 13, 22, 0.45)', name: 'SPECTRE RED' },
  orange: { hex: '#FF6B00', rgb: '255, 107, 0', glow: 'rgba(255, 107, 0, 0.45)', name: 'SOLAR ORANGE' },
  cyan: { hex: '#00F0FF', rgb: '0, 240, 255', glow: 'rgba(0, 240, 255, 0.45)', name: 'CYBER CYAN' },
  purple: { hex: '#A855F7', rgb: '168, 85, 247', glow: 'rgba(168, 85, 247, 0.45)', name: 'NEON PURPLE' },
  green: { hex: '#10B981', rgb: '16, 185, 129', glow: 'rgba(16, 185, 129, 0.45)', name: 'MATRIX GREEN' },
  gold: { hex: '#F59E0B', rgb: '245, 158, 11', glow: 'rgba(245, 158, 11, 0.45)', name: 'IMPERIAL GOLD' },
};

export const DEFAULT_SYMBOL_TEMPLATES: MarketSymbol[] = [
  { symbol: 'XAUUSD', displayName: 'Gold / US Dollar', category: 'Metals', digits: 2, pointSize: 0.01, minLot: 0.01, maxLot: 100, lotStep: 0.01, bid: null, ask: null, spread: null, enabled: true },
  { symbol: 'BTCUSD', displayName: 'Bitcoin / US Dollar', category: 'Crypto', digits: 2, pointSize: 0.01, minLot: 0.01, maxLot: 50, lotStep: 0.01, bid: null, ask: null, spread: null, enabled: true },
  { symbol: 'EURUSD', displayName: 'Euro / US Dollar', category: 'Forex', digits: 5, pointSize: 0.00001, minLot: 0.01, maxLot: 100, lotStep: 0.01, bid: null, ask: null, spread: null, enabled: true },
  { symbol: 'GBPUSD', displayName: 'British Pound / USD', category: 'Forex', digits: 5, pointSize: 0.00001, minLot: 0.01, maxLot: 100, lotStep: 0.01, bid: null, ask: null, spread: null, enabled: true },
  { symbol: 'USDJPY', displayName: 'US Dollar / Yen', category: 'Forex', digits: 3, pointSize: 0.001, minLot: 0.01, maxLot: 100, lotStep: 0.01, bid: null, ask: null, spread: null, enabled: false },
  { symbol: 'US30', displayName: 'Dow Jones 30 Cash', category: 'Indices', digits: 1, pointSize: 0.1, minLot: 0.01, maxLot: 50, lotStep: 0.01, bid: null, ask: null, spread: null, enabled: true },
  { symbol: 'NAS100', displayName: 'Nasdaq 100 Cash', category: 'Indices', digits: 1, pointSize: 0.1, minLot: 0.01, maxLot: 50, lotStep: 0.01, bid: null, ask: null, spread: null, enabled: true },
  { symbol: 'GER40', displayName: 'DAX 40 Index', category: 'Indices', digits: 1, pointSize: 0.1, minLot: 0.01, maxLot: 50, lotStep: 0.01, bid: null, ask: null, spread: null, enabled: false },
  { symbol: 'Volatility 75 Index', displayName: 'Deriv Vol 75 (Synthetics)', category: 'Synthetics', digits: 2, pointSize: 0.01, minLot: 0.001, maxLot: 20, lotStep: 0.001, bid: null, ask: null, spread: null, enabled: true },
];

export type ActiveNavTab = 'home' | 'robots' | 'metatrader' | 'reports' | 'settings' | 'admin';

const DEFAULT_PUBLIC_CONFIG: PublicAppConfig = {
  provider: 'tickerall',
  providerLabel: 'TickerAll Cloud API',
  dashboardUrl: 'https://tickerall.com/dashboard/accounts',
  hasApiKey: false,
  demoOnlyTesting: false,
  lastSyncStatus: 'idle',
  mobileRelease: {
    apkDownloadUrl: '',
    githubRepoUrl: '',
    apkVersion: '1.0.0',
    apkPopupEnabled: true,
    releaseNotes: 'Direct Android APK install with TickerAll Cloud API for MT4/MT5 broker accounts — zero PC bridge required.',
  },
};

interface TradingContextType {
  activeTab: ActiveNavTab;
  setActiveTab: (tab: ActiveNavTab) => void;

  publicConfig: PublicAppConfig;
  refreshPublicConfig: () => Promise<void>;
  adminToken: string | null;
  setAdminToken: (token: string | null) => void;

  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  toggleThemeMode: () => void;
  themeSettings: ThemeSettings;
  setAccentTheme: (theme: AccentTheme) => void;
  setThemeBrightness: (brightness: number) => void;

  user: UserProfile | null;
  updateUser: (data: Partial<UserProfile>) => Promise<void>;
  toggleTradingMode: (mode: 'DEMO' | 'LIVE') => Promise<void>;

  accounts: MT5Account[];
  activeAccount: MT5Account | null;
  setActiveAccount: (account: MT5Account) => void;
  addAccount: (data: {
    platform: MTPlatform;
    broker?: string;
    name?: string;
    login: string;
    password: string;
    server: string;
  }) => Promise<{ ok: boolean; error?: string; errorCode?: string; status?: number; account?: MT5Account }>;
  syncProviderAccounts: () => Promise<{ success: boolean; message: string }>;
  deleteAccount: (id: string) => Promise<boolean>;
  testAccountConnection: (id: string) => Promise<{ success: boolean; pingMs: number; message: string }>;
  connectAccount: (id: string, password?: string) => Promise<{
    ok: boolean;
    requiresPassword?: boolean;
    error?: string;
    errorCode?: string;
  }>;
  disconnectAccount: (id: string) => Promise<void>;

  robots: TradingRobot[];
  selectedRobot: TradingRobot;
  setSelectedRobotId: (id: RobotId) => void;
  toggleRobotStatus: (id: RobotId, newStatus: 'running' | 'paused' | 'stopped') => Promise<boolean>;
  hasVerifiedAccount: boolean;
  startError: string | null;
  clearStartError: () => void;
  updateRobotSettings: (id: RobotId, settings: any) => Promise<void>;
  updateRobotLotSize: (id: RobotId, fixedLot: number, switchToFixed?: boolean) => Promise<void>;
  updateRobotSensitivity: (id: RobotId, sensitivity: 'normal' | 'aggressive') => Promise<void>;
  updateRobotSymbols: (id: RobotId, symbols: string[]) => Promise<void>;
  evaluateRobotNow: (id: RobotId) => Promise<void>;
  deleteRobot: (id: RobotId) => void;

  positions: Position[];
  pendingOrders: PendingOrder[];
  tradeHistory: TradeRecord[];
  closePosition: (ticket: number) => Promise<void>;
  closeAllPositions: () => Promise<void>;
  modifyPosition: (ticket: number, sl?: number, tp?: number) => Promise<void>;
  cancelPendingOrder: (ticket: number) => Promise<void>;

  riskSettings: RiskManagementSettings;
  updateRiskSettings: (settings: Partial<RiskManagementSettings>) => Promise<void>;
  resetDailyRisk: () => Promise<void>;

  logs: RobotLogEntry[];
  debugEvents: ExecutionDebugEvent[];
  clearDebugEvents: () => Promise<void>;
  sendTestOrder: (
    mode: 'market_buy' | 'limit_order',
    symbol?: string,
    volume?: number
  ) => Promise<{ ok: boolean; error?: string; ticket?: number; orderId?: string }>;
  unreadAlertCount: number;
  clearAlertCount: () => void;

  symbols: MarketSymbol[];
  isResyncingSymbols: boolean;
  resyncSymbols: () => Promise<{ success: boolean; syncedCount: number; notSyncedCount: number; message: string }>;
  addCustomSymbol: (symbolName: string) => Promise<{ ok: boolean; symbol?: MarketSymbol; error?: string }>;
  toggleSymbolEnabled: (symbolName: string) => void;

  isSymbolModalOpen: boolean;
  setIsSymbolModalOpen: (open: boolean) => void;
  isRobotSettingsModalOpen: boolean;
  setIsRobotSettingsModalOpen: (open: boolean) => void;
  editingRobotId: RobotId | null;
  openRobotSettings: (id: RobotId) => void;
  isBacktestModalOpen: boolean;
  setIsBacktestModalOpen: (open: boolean) => void;
  backtestingRobotId: RobotId | null;
  openRobotBacktest: (id: RobotId) => void;
  isAddAccountModalOpen: boolean;
  setIsAddAccountModalOpen: (open: boolean) => void;
  isChartScannerModalOpen: boolean;
  setIsChartScannerModalOpen: (open: boolean) => void;
  isLiveWarningModalOpen: boolean;
  setIsLiveWarningModalOpen: (open: boolean) => void;
  isDeleteRobotModalOpen: boolean;
  setIsDeleteRobotModalOpen: (open: boolean) => void;
  isApkPopupOpen: boolean;
  setIsApkPopupOpen: (open: boolean) => void;
  positionToModify: Position | null;
  setPositionToModify: (pos: Position | null) => void;

  refreshAllData: () => Promise<void>;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const ROBOT_SETTINGS_STORAGE_KEY = 'spectre_robot_settings_v1';

function readPersistedRobotSettings(): Record<string, any> {
  try {
    const raw = localStorage.getItem(ROBOT_SETTINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writePersistedRobotSettings(robotId: RobotId, settings: any): void {
  try {
    const current = readPersistedRobotSettings();
    current[robotId] = {
      ...(current[robotId] || {}),
      ...settings,
    };
    localStorage.setItem(ROBOT_SETTINGS_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

const TradingContext = createContext<TradingContextType | undefined>(undefined);

export const TradingProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTab] = useState<ActiveNavTab>('home');
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('spectre_theme_mode');
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [accentTheme, setAccentThemeState] = useState<AccentTheme>('red');
  const [themeBrightness, setThemeBrightnessState] = useState<number>(1.0);

  const [publicConfig, setPublicConfig] = useState<PublicAppConfig>(DEFAULT_PUBLIC_CONFIG);
  // Admin session token lives strictly in React memory (never persisted to localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [accounts, setAccounts] = useState<MT5Account[]>([]);
  const [activeAccount, setActiveAccount] = useState<MT5Account | null>(null);
  const [robots, setRobots] = useState<TradingRobot[]>([]);
  const [selectedRobotId, setSelectedRobotIdState] = useState<RobotId>('crt_ai');
  const [positions, setPositions] = useState<Position[]>([]);
  const [pendingOrders, setPendingOrders] = useState<PendingOrder[]>([]);
  const [tradeHistory, setTradeHistory] = useState<TradeRecord[]>([]);
  const [logs, setLogs] = useState<RobotLogEntry[]>([]);
  const [debugEvents, setDebugEvents] = useState<ExecutionDebugEvent[]>([]);
  const [unreadAlertCount, setUnreadAlertCount] = useState<number>(0);
  const [symbols, setSymbols] = useState<MarketSymbol[]>(DEFAULT_SYMBOL_TEMPLATES);
  const [isResyncingSymbols, setIsResyncingSymbols] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);

  const [riskSettings, setRiskSettingsState] = useState<RiskManagementSettings>({
    maxDailyLossAmount: 750,
    maxDailyDrawdownPercent: 4.0,
    maxDailyProfitTarget: 1200,
    maxDailyTrades: 10,
    maxConsecutiveLosses: 3,
    maxFloatingDrawdownPercent: 5.0,
    closePositionsOnDailyLimit: true,
    closePositionsOnProfitTarget: false,
    brokerTimezone: 'GMT+2 (Server Time)',
    dailyResetTime: '00:00 Server Time',
    todayLoss: 0,
    todayProfit: 0,
    todayTrades: 0,
    consecutiveLosses: 0,
    isDailyLimitBreached: false,
    isDailyProfitReached: false,
    circuitBreakerActive: false,
  });

  const [isSymbolModalOpen, setIsSymbolModalOpen] = useState(false);
  const [isRobotSettingsModalOpen, setIsRobotSettingsModalOpen] = useState(false);
  const [editingRobotId, setEditingRobotId] = useState<RobotId | null>(null);
  const [isBacktestModalOpen, setIsBacktestModalOpen] = useState(false);
  const [backtestingRobotId, setBacktestingRobotId] = useState<RobotId | null>(null);
  const [isAddAccountModalOpen, setIsAddAccountModalOpen] = useState(false);
  const [isChartScannerModalOpen, setIsChartScannerModalOpen] = useState(false);
  const [isLiveWarningModalOpen, setIsLiveWarningModalOpen] = useState(false);
  const [isDeleteRobotModalOpen, setIsDeleteRobotModalOpen] = useState(false);
  const [isApkPopupOpen, setIsApkPopupOpen] = useState(false);
  const [positionToModify, setPositionToModify] = useState<Position | null>(null);
  const hydratedSettingsRef = React.useRef(false);

  const themeSettings: ThemeSettings = {
    mode: themeMode,
    accent: accentTheme,
    brightness: themeBrightness,
    hex: THEME_CONFIGS[accentTheme].hex,
    rgb: THEME_CONFIGS[accentTheme].rgb,
    glow: THEME_CONFIGS[accentTheme].glow,
  };

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', themeMode === 'dark');
    root.dataset.theme = themeMode;
    root.style.colorScheme = themeMode;
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', themeMode === 'dark' ? '#060709' : '#F8FAFC');
    }
    try {
      localStorage.setItem('spectre_theme_mode', themeMode);
    } catch {
      // Ignore storage access restrictions
    }
  }, [themeMode]);

  useEffect(() => {
    const config = THEME_CONFIGS[accentTheme];
    document.documentElement.style.setProperty('--accent-color', config.hex);
    document.documentElement.style.setProperty('--accent-rgb', config.rgb);
    document.documentElement.style.setProperty('--accent-glow', config.glow);
    document.documentElement.style.setProperty('--accent-brightness', String(themeBrightness));
  }, [accentTheme, themeBrightness]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3800);
  };

  const safeFetchJson = async (url: string) => {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  };

  const mergeSymbols = (brokerSyms: MarketSymbol[]) => {
    if (!Array.isArray(brokerSyms) || brokerSyms.length === 0) return;
    setSymbols(brokerSyms);
  };

  const syncAccountSelection = (accs: MT5Account[], currentMode?: 'DEMO' | 'LIVE') => {
    const mode = currentMode || user?.activeTradingMode;
    setActiveAccount(prev => {
      if (prev) {
        const updated = accs.find(a => a.id === prev.id);
        if (updated && (!mode || updated.accountType === mode || (updated.terminalOnline && updated.brokerVerified))) {
          return updated;
        }
      }
      const modeMatches = mode ? accs.filter(a => a.accountType === mode) : accs;
      return (
        modeMatches.find(a => a.status === 'connected' && a.terminalOnline && a.brokerVerified) ||
        accs.find(a => a.status === 'connected' && a.terminalOnline && a.brokerVerified) ||
        modeMatches[0] ||
        accs[0] ||
        null
      );
    });
  };

  const refreshPublicConfig = async () => {
    const cfgRes = await safeFetchJson('/api/public/app-config');
    if (cfgRes?.success && cfgRes.config) {
      setPublicConfig(cfgRes.config);
    }
  };

  const refreshAllData = async () => {
    try {
      const [cfgRes, uRes, aRes, rRes, pRes, poRes, repRes, lRes, dbgRes, rkRes, symRes] = await Promise.all([
        safeFetchJson('/api/public/app-config'),
        safeFetchJson('/api/auth/me'),
        safeFetchJson('/api/mt5/accounts'),
        safeFetchJson('/api/mt5/robots'),
        safeFetchJson('/api/mt5/positions'),
        safeFetchJson('/api/mt5/pending-orders'),
        safeFetchJson('/api/mt5/reports'),
        safeFetchJson('/api/mt5/logs'),
        safeFetchJson('/api/mt5/debug-console?limit=120'),
        safeFetchJson('/api/mt5/risk'),
        safeFetchJson('/api/mt5/symbols'),
      ]);

      if (cfgRes?.success && cfgRes.config) setPublicConfig(cfgRes.config);
      const mode = uRes?.success ? uRes.user.activeTradingMode : undefined;
      if (uRes?.success) setUser(uRes.user);
      if (aRes?.success) {
        setAccounts(aRes.accounts);
        syncAccountSelection(aRes.accounts, mode);
        if (aRes.accounts.some((a: MT5Account) => a.status === 'connected' && a.terminalOnline && a.brokerVerified)) {
          setStartError(null);
        }
      }
      if (rRes?.success) {
        let loadedRobots: TradingRobot[] = rRes.robots;
        if (!hydratedSettingsRef.current) {
          hydratedSettingsRef.current = true;
          const persisted = readPersistedRobotSettings();
          const updates = Object.entries(persisted) as Array<[RobotId, any]>;
          if (updates.length > 0) {
            const updatedList = await Promise.all(
              loadedRobots.map(async (robot) => {
                const saved = persisted[robot.id];
                if (!saved || typeof saved !== 'object') return robot;
                try {
                  const putRes = await fetch(`/api/mt5/robots/${robot.id}/settings`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ settings: saved }),
                  });
                  const putJson = await putRes.json().catch(() => null);
                  if (putJson?.success && putJson.robot) {
                    return putJson.robot as TradingRobot;
                  }
                } catch {
                  // Keep server default on network failure
                }
                return { ...robot, settings: { ...robot.settings, ...saved } };
              })
            );
            loadedRobots = updatedList;
          }
        }
        setRobots(loadedRobots);
      }
      if (pRes?.success) setPositions(pRes.positions);
      if (poRes?.success && Array.isArray(poRes.pendingOrders)) setPendingOrders(poRes.pendingOrders);
      if (repRes?.success) setTradeHistory(repRes.history);
      if (lRes?.success) setLogs(lRes.logs);
      if (dbgRes?.success && Array.isArray(dbgRes.events)) setDebugEvents(dbgRes.events);
      if (rkRes?.success) setRiskSettingsState(rkRes.riskSettings);
      if (symRes?.success && symRes.symbols?.length > 0) mergeSymbols(symRes.symbols);
    } catch (err) {
      console.warn('Initial data fetch error:', err);
    }
  };

  useEffect(() => {
    refreshAllData();
    const interval = setInterval(async () => {
      try {
        const [cfgRes, pRes, poRes, aRes, rRes, lRes, dbgRes, symRes, repRes, rkRes] = await Promise.all([
          safeFetchJson('/api/public/app-config'),
          safeFetchJson('/api/mt5/positions'),
          safeFetchJson('/api/mt5/pending-orders'),
          safeFetchJson('/api/mt5/accounts'),
          safeFetchJson('/api/mt5/robots'),
          safeFetchJson('/api/mt5/logs'),
          safeFetchJson('/api/mt5/debug-console?limit=120'),
          safeFetchJson('/api/mt5/symbols'),
          safeFetchJson('/api/mt5/reports'),
          safeFetchJson('/api/mt5/risk'),
        ]);
        if (cfgRes?.success && cfgRes.config) setPublicConfig(cfgRes.config);
        if (pRes?.success) setPositions(pRes.positions);
        if (poRes?.success && Array.isArray(poRes.pendingOrders)) setPendingOrders(poRes.pendingOrders);
        if (aRes?.success) {
          setAccounts(aRes.accounts);
          syncAccountSelection(aRes.accounts);
          if (aRes.accounts.some((a: MT5Account) => a.status === 'connected' && a.terminalOnline && a.brokerVerified)) {
            setStartError(null);
          }
        }
        if (rRes?.success) setRobots(rRes.robots);
        if (lRes?.success) setLogs(lRes.logs);
        if (dbgRes?.success && Array.isArray(dbgRes.events)) setDebugEvents(dbgRes.events);
        if (symRes?.success && symRes.symbols?.length > 0) mergeSymbols(symRes.symbols);
        if (repRes?.success) setTradeHistory(repRes.history);
        if (rkRes?.success) setRiskSettingsState(rkRes.riskSettings);
      } catch {
        // Silent catch for background poll
      }
    }, 2500);

    return () => clearInterval(interval);
  }, []);

  const setThemeMode = (mode: ThemeMode) => {
    setThemeModeState(mode);
    showToast(`Switched to ${mode === 'dark' ? 'Dark' : 'Light'} Mode`);
  };

  const toggleThemeMode = () => {
    setThemeModeState(prev => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      showToast(`Switched to ${next === 'dark' ? 'Dark' : 'Light'} Mode`);
      return next;
    });
  };

  const setAccentTheme = (theme: AccentTheme) => {
    setAccentThemeState(theme);
    showToast(`Accent theme set to ${THEME_CONFIGS[theme].name}`);
  };

  const setThemeBrightness = (b: number) => {
    setThemeBrightnessState(b);
  };

  const updateUser = async (data: Partial<UserProfile>) => {
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const d = await res.json();
      if (d.success) {
        setUser(d.user);
        showToast('Profile updated successfully');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const toggleTradingMode = async (mode: 'DEMO' | 'LIVE') => {
    if (mode === 'LIVE' && !user?.liveTradingAuthorized) {
      setIsLiveWarningModalOpen(true);
      return;
    }
    await updateUser({ activeTradingMode: mode });
    syncAccountSelection(accounts, mode);
    await refreshAllData();
    showToast(`Switched terminal mode to ${mode}`);
  };

  const syncProviderAccounts = async (): Promise<{ success: boolean; message: string }> => {
    try {
      const res = await fetch('/api/mt5/accounts/sync-provider', { method: 'POST' });
      const d = await res.json();
      await refreshAllData();
      const msg = d.message || (d.success ? 'Cloud accounts synced' : 'Cloud sync failed');
      showToast(msg);
      return { success: Boolean(d.success), message: msg };
    } catch {
      const msg = 'Failed to reach server for cloud API sync';
      showToast(msg);
      return { success: false, message: msg };
    }
  };

  const addAccount = async (data: {
    platform: MTPlatform;
    broker?: string;
    name?: string;
    login: string;
    password: string;
    server: string;
  }): Promise<{ ok: boolean; error?: string; errorCode?: string; status?: number; account?: MT5Account }> => {
    try {
      const res = await fetch('/api/mt5/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.success && d.account) {
        setAccounts(prev => {
          const filtered = prev.filter(a => a.id !== d.account.id && a.externalAccountId !== d.account.externalAccountId);
          return [...filtered, d.account];
        });
        setActiveAccount(d.account);
        if (Array.isArray(d.positions)) {
          setPositions(prev => [
            ...prev.filter(p => p.accountId !== d.account.id),
            ...d.positions,
          ]);
        }
        if (d.account.terminalOnline && d.account.brokerVerified) {
          setStartError(null);
        }
        showToast(
          d.message ||
            `Connected ${d.account.accountType} #${d.account.login} (${d.account.server}) — Balance: ${d.account.currency} ${Number(d.account.balance || 0).toFixed(2)}`
        );
        refreshAllData();
        return { ok: true, account: d.account };
      }
      const errMsg = d.error || d.message || `TickerAll API request failed (HTTP ${res.status}).`;
      showToast(errMsg);
      return {
        ok: false,
        error: errMsg,
        errorCode: d.errorCode,
        status: d.upstreamStatus || res.status,
      };
    } catch {
      const errMsg = 'Network error: Unable to reach the backend server for TickerAll session login.';
      showToast(errMsg);
      return { ok: false, error: errMsg, errorCode: 'NETWORK_ERROR', status: 0 };
    }
  };

  const deleteAccount = async (id: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/mt5/accounts/${id}`, { method: 'DELETE' });
      const d = await res.json();
      if (d.success) {
        const remaining = accounts.filter(a => a.id !== id);
        setAccounts(remaining);
        if (activeAccount?.id === id) {
          setActiveAccount(remaining[0] || null);
        }
        showToast('Account removed');
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const testAccountConnection = async (id: string) => {
    try {
      const res = await fetch(`/api/mt5/accounts/${id}/test`, { method: 'POST' });
      const d = await res.json();
      showToast(d.message || (d.success ? 'Cloud account ONLINE' : 'Cloud account OFFLINE'));
      refreshAllData();
      return d;
    } catch {
      return { success: false, pingMs: 0, message: 'Server unreachable' };
    }
  };

  const connectAccount = async (
    id: string,
    password?: string
  ): Promise<{ ok: boolean; requiresPassword?: boolean; error?: string; errorCode?: string }> => {
    try {
      const res = await fetch(`/api/mt5/accounts/${id}/connect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(password ? { password } : {}),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.success && d.account) {
        setAccounts(prev => prev.map(a => (a.id === d.account.id ? d.account : a)));
        setActiveAccount(d.account);
        if (Array.isArray(d.positions)) {
          setPositions(prev => [...prev.filter(p => p.accountId !== d.account.id), ...d.positions]);
        }
        showToast(d.message || `Synced #${d.account.login} via ${publicConfig.providerLabel}`);
        refreshAllData();
        return { ok: true };
      }
      const errMsg = d.error || d.message || `Failed to connect account (HTTP ${res.status})`;
      showToast(errMsg);
      refreshAllData();
      return {
        ok: false,
        requiresPassword: Boolean(d.requiresPassword),
        error: errMsg,
        errorCode: d.errorCode,
      };
    } catch {
      const errMsg = 'Network error syncing TickerAll account';
      showToast(errMsg);
      return { ok: false, error: errMsg, errorCode: 'NETWORK_ERROR' };
    }
  };

  const disconnectAccount = async (id: string) => {
    try {
      const res = await fetch(`/api/mt5/accounts/${id}/disconnect`, { method: 'POST' });
      const d = await res.json();
      if (d.success) {
        showToast('Cloud account disconnected');
        refreshAllData();
      }
    } catch {
      showToast('Error disconnecting account');
    }
  };

  const hasVerifiedAccount = accounts.some(
    a => a.status === 'connected' && a.terminalOnline === true && a.brokerVerified === true
  );

  const toggleRobotStatus = async (id: RobotId, newStatus: 'running' | 'paused' | 'stopped'): Promise<boolean> => {
    try {
      const res = await fetch(`/api/mt5/robots/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      const d = await res.json();
      if (res.ok && d.success) {
        setStartError(null);
        setRobots(prev => prev.map(r => (r.id === id ? d.robot : r)));
        if (d.activeTradingMode && user && user.activeTradingMode !== d.activeTradingMode) {
          setUser({ ...user, activeTradingMode: d.activeTradingMode });
        }
        showToast(
          newStatus === 'running' && d.verifiedAccount
            ? `${d.robot.displayName} is RUNNING on verified ${d.verifiedAccount.accountType} #${d.verifiedAccount.login}`
            : `${d.robot.displayName} is now ${newStatus === 'running' ? 'RUNNING' : 'STOPPED'}`
        );
        return true;
      }

      if (d.robot) {
        setRobots(prev => prev.map(r => (r.id === id ? d.robot : r)));
      }
      if (d.code === 'LIVE_AUTH_REQUIRED') {
        setIsLiveWarningModalOpen(true);
      }
      const errMsg = d.error || `Connect and verify a Demo or Live account via ${publicConfig.providerLabel} before starting.`;
      setStartError(errMsg);
      showToast(errMsg);
      return false;
    } catch {
      const errMsg = 'Failed to update robot state';
      setStartError(errMsg);
      showToast(errMsg);
      return false;
    }
  };

  const updateRobotSettings = async (id: RobotId, settings: any) => {
    writePersistedRobotSettings(id, settings);
    setRobots(prev =>
      prev.map(r => (r.id === id ? { ...r, settings: { ...r.settings, ...settings } } : r))
    );
    try {
      const res = await fetch(`/api/mt5/robots/${id}/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings }),
      });
      const d = await res.json();
      if (d.success && d.robot) {
        writePersistedRobotSettings(id, d.robot.settings);
        setRobots(prev => prev.map(r => (r.id === id ? d.robot : r)));
        showToast(`Strategy & lot settings saved for ${d.robot.displayName}`);
      }
    } catch {
      showToast('Failed to sync settings to server');
    }
  };

  const updateRobotLotSize = async (id: RobotId, fixedLot: number, switchToFixed = true) => {
    const clamped = Number(Math.min(100, Math.max(0.01, Number(fixedLot) || 0.01)).toFixed(2));
    const patch = switchToFixed ? { fixedLot: clamped, lotType: 'fixed' as const } : { fixedLot: clamped };
    writePersistedRobotSettings(id, patch);
    setRobots(prev =>
      prev.map(r => (r.id === id ? { ...r, settings: { ...r.settings, ...patch } } : r))
    );
    try {
      const res = await fetch(`/api/mt5/robots/${id}/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings: patch }),
      });
      const d = await res.json();
      if (d.success && d.robot) {
        writePersistedRobotSettings(id, d.robot.settings);
        setRobots(prev => prev.map(r => (r.id === id ? d.robot : r)));
      }
    } catch {
      // Optimistic state and localStorage already saved
    }
  };

  const updateRobotSensitivity = async (id: RobotId, sensitivity: 'normal' | 'aggressive') => {
    const patch = { signalSensitivity: sensitivity };
    writePersistedRobotSettings(id, patch);
    setRobots(prev =>
      prev.map(r => (r.id === id ? { ...r, settings: { ...r.settings, ...patch } } : r))
    );
    try {
      const res = await fetch(`/api/mt5/robots/${id}/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings: patch }),
      });
      const d = await res.json();
      if (d.success && d.robot) {
        writePersistedRobotSettings(id, d.robot.settings);
        setRobots(prev => prev.map(r => (r.id === id ? d.robot : r)));
        showToast(
          `${d.robot.displayName}: ${sensitivity === 'aggressive' ? 'Aggressive Scalping' : 'Normal'} mode active`
        );
      }
    } catch {
      showToast('Saved sensitivity locally — server sync retrying');
    }
  };

  const evaluateRobotNow = async (id: RobotId) => {
    try {
      const res = await fetch(`/api/mt5/robots/${id}/evaluate`, { method: 'POST' });
      const d = await res.json();
      if (d.success) {
        if (Array.isArray(d.logs)) setLogs(d.logs);
        showToast('Strategy scan completed — check Live Execution Console');
      }
    } catch {
      showToast('Unable to run strategy scan');
    }
  };

  const updateRobotSymbols = async (id: RobotId, symbolsList: string[]) => {
    try {
      const res = await fetch(`/api/mt5/robots/${id}/symbols`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbols: symbolsList }),
      });
      const d = await res.json();
      if (d.success) {
        setRobots(prev => prev.map(r => (r.id === id ? d.robot : r)));
        showToast('Active trading instruments updated');
      }
    } catch {
      showToast('Failed to update symbols');
    }
  };

  const deleteRobot = (id: RobotId) => {
    toggleRobotStatus(id, 'stopped');
    setRobots(prev => prev.filter(r => r.id !== id));
    showToast('Robot disconnected from terminal');
  };

  const closePosition = async (ticket: number) => {
    try {
      const res = await fetch('/api/mt5/positions/close', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticket }),
      });
      const d = await res.json();
      if (d.success) {
        showToast(`Position #${ticket} closed via ${publicConfig.providerLabel}`);
        refreshAllData();
      } else {
        showToast(d.error || 'Unable to close trade without live cloud API connection');
      }
    } catch {
      showToast('Error closing trade');
    }
  };

  const closeAllPositions = async () => {
    try {
      const res = await fetch('/api/mt5/positions/close-all', { method: 'POST' });
      const d = await res.json();
      if (d.success) {
        showToast(`Closed ${d.closedCount ?? 0} position(s) via ${publicConfig.providerLabel}`);
        refreshAllData();
      } else {
        showToast(d.error || 'No online cloud account connected');
      }
    } catch {
      showToast('Error closing positions');
    }
  };

  const modifyPosition = async (ticket: number, sl?: number, tp?: number) => {
    try {
      const res = await fetch(`/api/mt5/positions/${ticket}/modify`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sl, tp }),
      });
      const d = await res.json();
      if (d.success) {
        showToast(`SL/TP updated for ticket #${ticket} via ${publicConfig.providerLabel}`);
        refreshAllData();
      } else {
        showToast(d.error || 'No online cloud account connected');
      }
    } catch {
      showToast('Failed to modify position');
    }
  };

  const cancelPendingOrder = async (ticket: number) => {
    try {
      const res = await fetch(`/api/mt5/pending-orders/${ticket}`, { method: 'DELETE' });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.success) {
        setPendingOrders(prev => prev.filter(o => o.ticket !== ticket));
        showToast(`Pending order #${ticket} cancelled`);
        refreshAllData();
      } else {
        showToast(d.error || 'Failed to cancel pending order');
      }
    } catch {
      showToast('Error cancelling pending order');
    }
  };

  const clearDebugEvents = async () => {
    setDebugEvents([]);
    try {
      await fetch('/api/mt5/debug-console', { method: 'DELETE' });
    } catch {
      // Local state already cleared
    }
  };

  const sendTestOrder = async (
    mode: 'market_buy' | 'limit_order',
    symbol?: string,
    volume = 0.01
  ): Promise<{ ok: boolean; error?: string; ticket?: number; orderId?: string }> => {
    try {
      const res = await fetch('/api/mt5/orders/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, symbol, volume }),
      });
      const d = await res.json().catch(() => ({}));
      if (Array.isArray(d.debugEvents)) {
        setDebugEvents(d.debugEvents);
      }
      if (res.ok && d.success) {
        if (d.position) {
          setPositions(prev => [d.position, ...prev.filter(p => p.ticket !== d.position.ticket)]);
        }
        if (d.pendingOrder) {
          setPendingOrders(prev => [d.pendingOrder, ...prev.filter(o => o.ticket !== d.pendingOrder.ticket)]);
        }
        const ticket = d.orderResult?.ticket ?? d.position?.ticket ?? d.pendingOrder?.ticket;
        const orderId = d.orderResult?.orderId;
        showToast(
          mode === 'market_buy'
            ? `Test Market Buy filled (#${ticket || orderId || 'OK'})`
            : `Test Limit Order placed (#${ticket || orderId || 'OK'})`
        );
        void refreshAllData();
        return { ok: true, ticket, orderId };
      }
      const errMsg = d.error || `Test order rejected (HTTP ${res.status})`;
      showToast(errMsg);
      return { ok: false, error: errMsg };
    } catch {
      const errMsg = 'Network error sending test order to backend';
      showToast(errMsg);
      return { ok: false, error: errMsg };
    }
  };

  const updateRiskSettings = async (settings: Partial<RiskManagementSettings>) => {
    try {
      const res = await fetch('/api/mt5/risk', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const d = await res.json();
      if (d.success) {
        setRiskSettingsState(d.riskSettings);
        showToast('Daily risk parameters synchronized');
      }
    } catch {
      showToast('Failed to update risk controls');
    }
  };

  const resetDailyRisk = async () => {
    try {
      const res = await fetch('/api/mt5/risk/reset-daily', { method: 'POST' });
      const d = await res.json();
      if (d.success) {
        setRiskSettingsState(d.riskSettings);
        showToast('Daily drawdown & target counters reset');
      }
    } catch {
      showToast('Failed to reset daily counters');
    }
  };

  const resyncSymbols = async (): Promise<{
    success: boolean;
    syncedCount: number;
    notSyncedCount: number;
    message: string;
  }> => {
    setIsResyncingSymbols(true);
    try {
      const res = await fetch('/api/mt5/symbols/resync', { method: 'POST' });
      const d = await res.json();
      if (d.success && Array.isArray(d.symbols)) {
        mergeSymbols(d.symbols);
        const msg = d.message || `Resynced: ${d.syncedCount} Synced / Good`;
        showToast(msg);
        return {
          success: true,
          syncedCount: d.syncedCount ?? 0,
          notSyncedCount: d.notSyncedCount ?? 0,
          message: msg,
        };
      }
      const errMsg = d.error || 'Failed to resync symbols';
      showToast(errMsg);
      return { success: false, syncedCount: 0, notSyncedCount: symbols.length, message: errMsg };
    } catch {
      const errMsg = 'Network error while resyncing symbols';
      showToast(errMsg);
      return { success: false, syncedCount: 0, notSyncedCount: symbols.length, message: errMsg };
    } finally {
      setIsResyncingSymbols(false);
    }
  };

  const addCustomSymbol = async (
    symbolName: string
  ): Promise<{ ok: boolean; symbol?: MarketSymbol; error?: string }> => {
    try {
      const res = await fetch('/api/mt5/symbols/custom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: symbolName }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.success) {
        if (Array.isArray(d.symbols)) mergeSymbols(d.symbols);
        const added: MarketSymbol | undefined = d.symbol;
        showToast(
          added?.syncStatus === 'synced'
            ? `${added.symbol} synced (${added.bid})`
            : `${symbolName} added (${added?.syncReason || 'Not synced'})`
        );
        return { ok: true, symbol: added };
      }
      return { ok: false, error: d.error || 'Invalid symbol name' };
    } catch {
      return { ok: false, error: 'Unable to reach server to add symbol' };
    }
  };

  const toggleSymbolEnabled = (symbolName: string) => {
    setSymbols(prev => prev.map(s => (s.symbol === symbolName ? { ...s, enabled: !s.enabled } : s)));
  };

  const openRobotSettings = (id: RobotId) => {
    setEditingRobotId(id);
    setIsRobotSettingsModalOpen(true);
  };

  const openRobotBacktest = (id: RobotId) => {
    setBacktestingRobotId(id);
    setIsBacktestModalOpen(true);
  };

  const clearAlertCount = () => {
    setUnreadAlertCount(0);
  };

  const clearStartError = () => {
    setStartError(null);
  };

  const selectedRobot = robots.find(r => r.id === selectedRobotId) || robots[0] || {
    id: 'crt_ai' as RobotId,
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
      breakEvenTriggerPoints: 220,
      trailingStopDistancePoints: 180,
      partialProfitPercent: 50,
      tradeDirection: 'both',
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
  };

  return (
    <TradingContext.Provider
      value={{
        activeTab,
        setActiveTab,
        publicConfig,
        refreshPublicConfig,
        adminToken,
        setAdminToken,
        themeMode,
        setThemeMode,
        toggleThemeMode,
        themeSettings,
        setAccentTheme,
        setThemeBrightness,
        user,
        updateUser,
        toggleTradingMode,
        accounts,
        activeAccount,
        setActiveAccount,
        addAccount,
        syncProviderAccounts,
        deleteAccount,
        testAccountConnection,
        connectAccount,
        disconnectAccount,
        robots,
        selectedRobot,
        setSelectedRobotId: setSelectedRobotIdState,
        toggleRobotStatus,
        hasVerifiedAccount,
        startError,
        clearStartError,
        updateRobotSettings,
        updateRobotLotSize,
        updateRobotSensitivity,
        updateRobotSymbols,
        evaluateRobotNow,
        deleteRobot,
        positions,
        pendingOrders,
        tradeHistory,
        closePosition,
        closeAllPositions,
        modifyPosition,
        cancelPendingOrder,
        riskSettings,
        updateRiskSettings,
        resetDailyRisk,
        logs,
        debugEvents,
        clearDebugEvents,
        sendTestOrder,
        unreadAlertCount,
        clearAlertCount,
        symbols,
        isResyncingSymbols,
        resyncSymbols,
        addCustomSymbol,
        toggleSymbolEnabled,
        isSymbolModalOpen,
        setIsSymbolModalOpen,
        isRobotSettingsModalOpen,
        setIsRobotSettingsModalOpen,
        editingRobotId,
        openRobotSettings,
        isBacktestModalOpen,
        setIsBacktestModalOpen,
        backtestingRobotId,
        openRobotBacktest,
        isAddAccountModalOpen,
        setIsAddAccountModalOpen,
        isChartScannerModalOpen,
        setIsChartScannerModalOpen,
        isLiveWarningModalOpen,
        setIsLiveWarningModalOpen,
        isDeleteRobotModalOpen,
        setIsDeleteRobotModalOpen,
        isApkPopupOpen,
        setIsApkPopupOpen,
        positionToModify,
        setPositionToModify,
        refreshAllData,
        toastMessage,
        showToast,
      }}
    >
      {children}
    </TradingContext.Provider>
  );
};

export const useTrading = (): TradingContextType => {
  const context = useContext(TradingContext);
  if (!context) {
    throw new Error('useTrading must be used within a TradingProvider');
  }
  return context;
};
