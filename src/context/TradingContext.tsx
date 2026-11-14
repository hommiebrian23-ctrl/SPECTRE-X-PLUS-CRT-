import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import type { 
  UserProfile, 
  MT5Account, 
  TradingRobot, 
  Position, 
  TradeRecord, 
  RiskManagementSettings, 
  RobotLogEntry,
  AccentTheme,
  ThemeSettings,
  RobotId,
  MarketSymbol
} from '../types/index.ts';

export const THEME_CONFIGS: Record<AccentTheme, { hex: string; rgb: string; glow: string; name: string }> = {
  red: { hex: '#F20D16', rgb: '242, 13, 22', glow: 'rgba(242, 13, 22, 0.45)', name: 'SPECTRE RED' },
  orange: { hex: '#FF6B00', rgb: '255, 107, 0', glow: 'rgba(255, 107, 0, 0.45)', name: 'SOLAR ORANGE' },
  cyan: { hex: '#00F0FF', rgb: '0, 240, 255', glow: 'rgba(0, 240, 255, 0.45)', name: 'CYBER CYAN' },
  purple: { hex: '#A855F7', rgb: '168, 85, 247', glow: 'rgba(168, 85, 247, 0.45)', name: 'NEON PURPLE' },
  green: { hex: '#10B981', rgb: '16, 185, 129', glow: 'rgba(16, 185, 129, 0.45)', name: 'MATRIX GREEN' },
  gold: { hex: '#F59E0B', rgb: '245, 158, 11', glow: 'rgba(245, 158, 11, 0.45)', name: 'IMPERIAL GOLD' }
};

export const AVAILABLE_SYMBOLS: MarketSymbol[] = [
  { symbol: 'XAUUSD', displayName: 'Gold / US Dollar', category: 'Metals', digits: 2, pointSize: 0.01, minLot: 0.01, maxLot: 100, lotStep: 0.01, bid: 2718.40, ask: 2718.60, spread: 2.0, enabled: true },
  { symbol: 'BTCUSD', displayName: 'Bitcoin / US Dollar', category: 'Crypto', digits: 2, pointSize: 0.01, minLot: 0.01, maxLot: 50, lotStep: 0.01, bid: 87150.00, ask: 87165.00, spread: 15.0, enabled: true },
  { symbol: 'EURUSD', displayName: 'Euro / US Dollar', category: 'Forex', digits: 5, pointSize: 0.00001, minLot: 0.01, maxLot: 100, lotStep: 0.01, bid: 1.08450, ask: 1.08462, spread: 1.2, enabled: true },
  { symbol: 'GBPUSD', displayName: 'British Pound / USD', category: 'Forex', digits: 5, pointSize: 0.00001, minLot: 0.01, maxLot: 100, lotStep: 0.01, bid: 1.29820, ask: 1.29835, spread: 1.5, enabled: true },
  { symbol: 'USDJPY', displayName: 'US Dollar / Yen', category: 'Forex', digits: 3, pointSize: 0.001, minLot: 0.01, maxLot: 100, lotStep: 0.01, bid: 153.420, ask: 153.435, spread: 1.5, enabled: false },
  { symbol: 'US30', displayName: 'Dow Jones 30 Cash', category: 'Indices', digits: 1, pointSize: 0.1, minLot: 0.01, maxLot: 50, lotStep: 0.01, bid: 43850.0, ask: 43853.0, spread: 3.0, enabled: true },
  { symbol: 'NAS100', displayName: 'Nasdaq 100 Cash', category: 'Indices', digits: 1, pointSize: 0.1, minLot: 0.01, maxLot: 50, lotStep: 0.01, bid: 20640.0, ask: 20642.5, spread: 2.5, enabled: true },
  { symbol: 'GER40', displayName: 'DAX 40 Index', category: 'Indices', digits: 1, pointSize: 0.1, minLot: 0.01, maxLot: 50, lotStep: 0.01, bid: 19280.0, ask: 19282.0, spread: 2.0, enabled: false },
  { symbol: 'Volatility 75 Index', displayName: 'Deriv Vol 75 (Synthetics)', category: 'Synthetics', digits: 2, pointSize: 0.01, minLot: 0.001, maxLot: 20, lotStep: 0.001, bid: 412500.20, ask: 412520.50, spread: 20.3, enabled: true },
];

export type ActiveNavTab = 'home' | 'robots' | 'metatrader' | 'reports' | 'settings';

interface TradingContextType {
  // Navigation
  activeTab: ActiveNavTab;
  setActiveTab: (tab: ActiveNavTab) => void;

  // Theme
  themeSettings: ThemeSettings;
  setAccentTheme: (theme: AccentTheme) => void;
  setThemeBrightness: (brightness: number) => void;

  // User
  user: UserProfile | null;
  updateUser: (data: Partial<UserProfile>) => Promise<void>;
  toggleTradingMode: (mode: 'DEMO' | 'LIVE') => Promise<void>;

  // Accounts
  accounts: MT5Account[];
  activeAccount: MT5Account | null;
  setActiveAccount: (account: MT5Account) => void;
  addAccount: (data: Partial<MT5Account>) => Promise<boolean>;
  deleteAccount: (id: string) => Promise<boolean>;
  testAccountConnection: (id: string) => Promise<{ success: boolean; pingMs: number; message: string }>;
  connectAccount: (id: string) => Promise<void>;
  disconnectAccount: (id: string) => Promise<void>;

  // Robots
  robots: TradingRobot[];
  selectedRobot: TradingRobot;
  setSelectedRobotId: (id: RobotId) => void;
  toggleRobotStatus: (id: RobotId, newStatus: 'running' | 'paused' | 'stopped') => Promise<void>;
  updateRobotSettings: (id: RobotId, settings: any) => Promise<void>;
  updateRobotSymbols: (id: RobotId, symbols: string[]) => Promise<void>;
  deleteRobot: (id: RobotId) => void;

  // Live Positions & Trades
  positions: Position[];
  tradeHistory: TradeRecord[];
  closePosition: (ticket: number) => Promise<void>;
  closeAllPositions: () => Promise<void>;
  modifyPosition: (ticket: number, sl?: number, tp?: number) => Promise<void>;

  // Risk
  riskSettings: RiskManagementSettings;
  updateRiskSettings: (settings: Partial<RiskManagementSettings>) => Promise<void>;
  resetDailyRisk: () => Promise<void>;

  // Logs & Notifications
  logs: RobotLogEntry[];
  unreadAlertCount: number;
  clearAlertCount: () => void;

  // Symbols
  symbols: MarketSymbol[];
  toggleSymbolEnabled: (symbolName: string) => void;

  // Modals state
  isSymbolModalOpen: boolean;
  setIsSymbolModalOpen: (open: boolean) => void;
  isRobotSettingsModalOpen: boolean;
  setIsRobotSettingsModalOpen: (open: boolean) => void;
  editingRobotId: RobotId | null;
  openRobotSettings: (id: RobotId) => void;
  isAddAccountModalOpen: boolean;
  setIsAddAccountModalOpen: (open: boolean) => void;
  isEASetupModalOpen: boolean;
  setIsEASetupModalOpen: (open: boolean) => void;
  isChartScannerModalOpen: boolean;
  setIsChartScannerModalOpen: (open: boolean) => void;
  isLiveWarningModalOpen: boolean;
  setIsLiveWarningModalOpen: (open: boolean) => void;
  isDeleteRobotModalOpen: boolean;
  setIsDeleteRobotModalOpen: (open: boolean) => void;
  positionToModify: Position | null;
  setPositionToModify: (pos: Position | null) => void;

  // Utilities
  refreshAllData: () => Promise<void>;
  downloadEAScript: () => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const TradingContext = createContext<TradingContextType | undefined>(undefined);

export const TradingProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTab] = useState<ActiveNavTab>('home');
  const [accentTheme, setAccentThemeState] = useState<AccentTheme>('red');
  const [themeBrightness, setThemeBrightnessState] = useState<number>(1.0);
  
  const [user, setUser] = useState<UserProfile | null>(null);
  const [accounts, setAccounts] = useState<MT5Account[]>([]);
  const [activeAccount, setActiveAccount] = useState<MT5Account | null>(null);
  const [robots, setRobots] = useState<TradingRobot[]>([]);
  const [selectedRobotId, setSelectedRobotIdState] = useState<RobotId>('crt_ai');
  const [positions, setPositions] = useState<Position[]>([]);
  const [tradeHistory, setTradeHistory] = useState<TradeRecord[]>([]);
  const [logs, setLogs] = useState<RobotLogEntry[]>([]);
  const [unreadAlertCount, setUnreadAlertCount] = useState<number>(0);
  const [symbols, setSymbols] = useState<MarketSymbol[]>(AVAILABLE_SYMBOLS);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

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
    todayProfit: 470.50,
    todayTrades: 3,
    consecutiveLosses: 0,
    isDailyLimitBreached: false,
    isDailyProfitReached: false,
    circuitBreakerActive: false,
  });

  // Modal Dialogs
  const [isSymbolModalOpen, setIsSymbolModalOpen] = useState(false);
  const [isRobotSettingsModalOpen, setIsRobotSettingsModalOpen] = useState(false);
  const [editingRobotId, setEditingRobotId] = useState<RobotId | null>(null);
  const [isAddAccountModalOpen, setIsAddAccountModalOpen] = useState(false);
  const [isEASetupModalOpen, setIsEASetupModalOpen] = useState(false);
  const [isChartScannerModalOpen, setIsChartScannerModalOpen] = useState(false);
  const [isLiveWarningModalOpen, setIsLiveWarningModalOpen] = useState(false);
  const [isDeleteRobotModalOpen, setIsDeleteRobotModalOpen] = useState(false);
  const [positionToModify, setPositionToModify] = useState<Position | null>(null);

  const themeSettings: ThemeSettings = {
    accent: accentTheme,
    brightness: themeBrightness,
    hex: THEME_CONFIGS[accentTheme].hex,
    rgb: THEME_CONFIGS[accentTheme].rgb,
    glow: THEME_CONFIGS[accentTheme].glow,
  };

  // Sync CSS variables when theme changes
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
    }, 3500);
  };

  // Fetch initial data
  const refreshAllData = async () => {
    try {
      const [uRes, aRes, rRes, pRes, repRes, lRes, rkRes] = await Promise.all([
        fetch('/api/auth/me').then(r => r.json()),
        fetch('/api/mt5/accounts').then(r => r.json()),
        fetch('/api/mt5/robots').then(r => r.json()),
        fetch('/api/mt5/positions').then(r => r.json()),
        fetch('/api/mt5/reports').then(r => r.json()),
        fetch('/api/mt5/logs').then(r => r.json()),
        fetch('/api/mt5/risk').then(r => r.json()),
      ]);

      if (uRes.success) setUser(uRes.user);
      if (aRes.success) {
        setAccounts(aRes.accounts);
        if (!activeAccount && aRes.accounts.length > 0) {
          const conn = aRes.accounts.find((a: MT5Account) => a.status === 'connected') || aRes.accounts[0];
          setActiveAccount(conn);
        }
      }
      if (rRes.success) setRobots(rRes.robots);
      if (pRes.success) setPositions(pRes.positions);
      if (repRes.success) setTradeHistory(repRes.history);
      if (lRes.success) setLogs(lRes.logs);
      if (rkRes.success) setRiskSettingsState(rkRes.riskSettings);
    } catch (err) {
      console.warn('Initial data fetch error:', err);
    }
  };

  useEffect(() => {
    refreshAllData();
    // Poll data every 3 seconds to keep quote tickers and positions synchronized
    const interval = setInterval(async () => {
      try {
        const [pRes, aRes, lRes] = await Promise.all([
          fetch('/api/mt5/positions').then(r => r.json()),
          fetch('/api/mt5/accounts').then(r => r.json()),
          fetch('/api/mt5/logs').then(r => r.json()),
        ]);
        if (pRes?.success) setPositions(pRes.positions);
        if (aRes?.success) {
          setAccounts(aRes.accounts);
          setActiveAccount(prev => {
            if (!prev) return aRes.accounts[0] || null;
            return aRes.accounts.find((a: MT5Account) => a.id === prev.id) || prev;
          });
        }
        if (lRes?.success) setLogs(lRes.logs);
      } catch (e) {
        // Silent catch for background heartbeat
      }
    }, 3000);

    return () => clearInterval(interval);
  }, []);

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
    showToast(`Switched terminal mode to ${mode}`);
  };

  const addAccount = async (data: Partial<MT5Account>): Promise<boolean> => {
    try {
      const res = await fetch('/api/mt5/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const d = await res.json();
      if (d.success) {
        setAccounts(prev => [...prev, d.account]);
        setActiveAccount(d.account);
        showToast(`Connected ${data.broker} account ${data.login}`);
        return true;
      }
      return false;
    } catch (err) {
      showToast('Failed to add account');
      return false;
    }
  };

  const deleteAccount = async (id: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/mt5/accounts/${id}`, { method: 'DELETE' });
      const d = await res.json();
      if (d.success) {
        setAccounts(prev => prev.filter(a => a.id !== id));
        if (activeAccount?.id === id) {
          setActiveAccount(accounts.find(a => a.id !== id) || null);
        }
        showToast('Account removed');
        return true;
      }
      return false;
    } catch (err) {
      return false;
    }
  };

  const testAccountConnection = async (id: string) => {
    try {
      const res = await fetch(`/api/mt5/accounts/${id}/test`, { method: 'POST' });
      const d = await res.json();
      if (d.success) {
        showToast(`Terminal ping: ${d.pingMs}ms. Connection OK`);
        refreshAllData();
      }
      return d;
    } catch (err) {
      return { success: false, pingMs: 0, message: 'Server unreachable' };
    }
  };

  const connectAccount = async (id: string) => {
    try {
      const res = await fetch(`/api/mt5/accounts/${id}/connect`, { method: 'POST' });
      const d = await res.json();
      if (d.success) {
        showToast('MT5 Terminal connected');
        refreshAllData();
      }
    } catch (err) {
      showToast('Error connecting terminal');
    }
  };

  const disconnectAccount = async (id: string) => {
    try {
      const res = await fetch(`/api/mt5/accounts/${id}/disconnect`, { method: 'POST' });
      const d = await res.json();
      if (d.success) {
        showToast('MT5 Terminal disconnected');
        refreshAllData();
      }
    } catch (err) {
      showToast('Error disconnecting terminal');
    }
  };

  const toggleRobotStatus = async (id: RobotId, newStatus: 'running' | 'paused' | 'stopped') => {
    try {
      const res = await fetch(`/api/mt5/robots/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      const d = await res.json();
      if (d.success) {
        setRobots(prev => prev.map(r => (r.id === id ? d.robot : r)));
        showToast(`${d.robot.name} is now ${newStatus.toUpperCase()}`);
      }
    } catch (err) {
      showToast('Failed to update robot state');
    }
  };

  const updateRobotSettings = async (id: RobotId, settings: any) => {
    try {
      const res = await fetch(`/api/mt5/robots/${id}/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings }),
      });
      const d = await res.json();
      if (d.success) {
        setRobots(prev => prev.map(r => (r.id === id ? d.robot : r)));
        showToast('Strategy parameters saved & synced with EA');
      }
    } catch (err) {
      showToast('Failed to save settings');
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
    } catch (err) {
      showToast('Failed to update symbols');
    }
  };

  const deleteRobot = (id: RobotId) => {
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
        setPositions(prev => prev.filter(p => p.ticket !== ticket));
        showToast(`Position #${ticket} closed successfully`);
        refreshAllData();
      }
    } catch (err) {
      showToast('Error closing trade');
    }
  };

  const closeAllPositions = async () => {
    try {
      const res = await fetch('/api/mt5/positions/close-all', { method: 'POST' });
      const d = await res.json();
      if (d.success) {
        setPositions([]);
        showToast(`Emergency: Closed all ${d.closedCount} positions`);
        refreshAllData();
      }
    } catch (err) {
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
        setPositions(prev => prev.map(p => (p.ticket === ticket ? d.position : p)));
        showToast(`SL/TP updated for #${ticket}`);
      }
    } catch (err) {
      showToast('Failed to modify position');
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
    } catch (err) {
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
    } catch (err) {
      showToast('Failed to reset daily counters');
    }
  };

  const toggleSymbolEnabled = (symbolName: string) => {
    setSymbols(prev => prev.map(s => (s.symbol === symbolName ? { ...s, enabled: !s.enabled } : s)));
  };

  const openRobotSettings = (id: RobotId) => {
    setEditingRobotId(id);
    setIsRobotSettingsModalOpen(true);
  };

  const downloadEAScript = () => {
    window.location.href = '/api/mt5/bridge/download-ea';
    showToast('Downloading Spectre_Bridge_EA.mq5...');
  };

  const clearAlertCount = () => {
    setUnreadAlertCount(0);
  };

  // The active robot on dashboard
  const selectedRobot = robots.find(r => r.id === selectedRobotId) || robots[0] || {
    id: 'crt_ai' as RobotId,
    name: 'CRT SMART TRADER',
    displayName: 'SPECTRE X PLUS',
    tagline: 'Candle Range Theory & Liquidity Sweeps',
    strategy: 'CRT (Candle Range Theory)',
    avatar: '/assets/aistudio/image_20261024-170351__9325d73b.png',
    status: 'running',
    assignedSymbols: ['XAUUSD', 'EURUSD', 'BTCUSD'],
    settings: {
      lotType: 'risk_percent',
      fixedLot: 0.10,
      riskPercent: 1.5,
      maxOpenTrades: 3,
      stopLossPoints: 250,
      takeProfit1Points: 500,
      breakEvenTriggerPoints: 220,
      trailingStopDistancePoints: 180,
      partialProfitPercent: 50,
      tradeDirection: 'both',
    },
    performance: {
      totalTrades: 64,
      winningTrades: 49,
      losingTrades: 15,
      winRate: 76.5,
      grossProfit: 5820.00,
      grossLoss: 1410.00,
      netProfit: 4410.00,
      profitFactor: 4.12,
      maxDrawdownPercent: 3.8,
      todayProfit: 340.50,
      todayTrades: 3,
    }
  };

  return (
    <TradingContext.Provider
      value={{
        activeTab,
        setActiveTab,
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
        deleteAccount,
        testAccountConnection,
        connectAccount,
        disconnectAccount,
        robots,
        selectedRobot,
        setSelectedRobotId: setSelectedRobotIdState,
        toggleRobotStatus,
        updateRobotSettings,
        updateRobotSymbols,
        deleteRobot,
        positions,
        tradeHistory,
        closePosition,
        closeAllPositions,
        modifyPosition,
        riskSettings,
        updateRiskSettings,
        resetDailyRisk,
        logs,
        unreadAlertCount,
        clearAlertCount,
        symbols,
        toggleSymbolEnabled,
        isSymbolModalOpen,
        setIsSymbolModalOpen,
        isRobotSettingsModalOpen,
        setIsRobotSettingsModalOpen,
        editingRobotId,
        openRobotSettings,
        isAddAccountModalOpen,
        setIsAddAccountModalOpen,
        isEASetupModalOpen,
        setIsEASetupModalOpen,
        isChartScannerModalOpen,
        setIsChartScannerModalOpen,
        isLiveWarningModalOpen,
        setIsLiveWarningModalOpen,
        isDeleteRobotModalOpen,
        setIsDeleteRobotModalOpen,
        positionToModify,
        setPositionToModify,
        refreshAllData,
        downloadEAScript,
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
