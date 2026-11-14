import React from 'react';
import { useTrading, ActiveNavTab } from '../context/TradingContext.tsx';
import { Home, Bot, TrendingUp, BarChart3, Settings } from 'lucide-react';

export const BottomNav: React.FC = () => {
  const { activeTab, setActiveTab } = useTrading();

  const tabs: { id: ActiveNavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'robots', label: 'Robots', icon: Bot },
    { id: 'metatrader', label: 'Metatrader', icon: TrendingUp },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <nav className="fixed bottom-3 left-0 right-0 z-40 px-3 sm:px-6 pointer-events-none">
      <div className="max-w-md mx-auto pointer-events-auto">
        <div className="flex items-center justify-around bg-[#0c0e14]/90 backdrop-blur-xl border border-white/10 rounded-full p-1.5 shadow-2xl shadow-black/80">
          {tabs.map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center justify-center gap-1.5 px-3 py-2 rounded-full transition-all duration-300 min-h-[44px] min-w-[52px] ${
                  isActive
                    ? 'bg-[var(--accent-color)] text-white font-bold glow-accent shadow-lg'
                    : 'text-zinc-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className={`w-4 h-4 transition-transform ${isActive ? 'scale-110' : ''}`} />
                <span className={`text-[11px] tracking-wide transition-all ${isActive ? 'inline-block font-semibold' : 'hidden sm:inline-block'}`}>
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
};
