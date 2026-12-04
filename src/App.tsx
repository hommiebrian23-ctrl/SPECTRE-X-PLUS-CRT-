/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { TradingProvider, useTrading } from './context/TradingContext.tsx';
import { TopBar } from './components/TopBar.tsx';
import { BottomNav } from './components/BottomNav.tsx';
import { HomeDashboard } from './components/HomeDashboard.tsx';
import { RobotsView } from './components/RobotsView.tsx';
import { MetatraderView } from './components/MetatraderView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { AdminView } from './components/AdminView.tsx';

// Modals & Popups
import { SymbolSelectorModal } from './components/Modals/SymbolSelectorModal.tsx';
import { RobotSettingsModal } from './components/Modals/RobotSettingsModal.tsx';
import { BacktestModal } from './components/Modals/BacktestModal.tsx';
import { AddAccountModal } from './components/Modals/AddAccountModal.tsx';
import { ChartScannerModal } from './components/Modals/ChartScannerModal.tsx';
import { ModifyPositionModal } from './components/Modals/ModifyPositionModal.tsx';
import { LiveTradingWarningModal } from './components/Modals/LiveTradingWarningModal.tsx';
import { DeleteRobotConfirmModal } from './components/Modals/DeleteRobotConfirmModal.tsx';
import { ApkDownloadPopup } from './components/ApkDownloadPopup.tsx';
import { OfflineIndicator } from './components/PWAInstallBanner.tsx';

const AppContent: React.FC = () => {
  const { activeTab, toastMessage } = useTrading();

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#060709] text-[#0F172A] dark:text-white flex flex-col font-sans selection:bg-[var(--accent-color)] selection:text-white cyber-grid relative transition-colors duration-200">
      {/* Global Top Bar */}
      <TopBar />

      {/* Main View Area */}
      <main className="flex-1 w-full relative">
        {activeTab === 'home' && <HomeDashboard />}
        {activeTab === 'robots' && <RobotsView />}
        {activeTab === 'metatrader' && <MetatraderView />}
        {activeTab === 'reports' && <ReportsView />}
        {activeTab === 'settings' && <SettingsView />}
        {activeTab === 'admin' && <AdminView />}
      </main>

      {/* Bottom Capsule Navigation */}
      <BottomNav />

      {/* All Modal Dialogs & Mobile APK Popup */}
      <SymbolSelectorModal />
      <RobotSettingsModal />
      <BacktestModal />
      <AddAccountModal />
      <ChartScannerModal />
      <ModifyPositionModal />
      <LiveTradingWarningModal />
      <DeleteRobotConfirmModal />
      <ApkDownloadPopup />
      <OfflineIndicator />

      {/* Global Toast Alert */}
      {toastMessage && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 pointer-events-none transition-all duration-300">
          <div className="px-4 py-2 rounded-full bg-white/95 dark:bg-black/90 border border-[var(--accent-color)] text-[#0F172A] dark:text-white text-xs font-semibold glow-accent shadow-2xl flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[var(--accent-color)] animate-ping" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}
    </div>
  );
};

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message || 'Unexpected terminal error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#060709] text-[#0F172A] dark:text-white flex items-center justify-center p-6">
          <div className="cyber-panel rounded-3xl p-6 max-w-md w-full text-center space-y-4 border-red-500/40">
            <h1 className="text-lg font-black uppercase text-red-600 dark:text-red-400">Terminal Recovery Mode</h1>
            <p className="text-xs text-slate-600 dark:text-zinc-400">{this.state.errorMessage}</p>
            <button
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="px-5 py-2 rounded-xl bg-[#F20D16] text-white text-xs font-bold uppercase"
            >
              Reload Interface
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <TradingProvider>
        <AppContent />
      </TradingProvider>
    </AppErrorBoundary>
  );
}
