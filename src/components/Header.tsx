import React from 'react';
import { LogOut, Moon, RefreshCw, Sun, User } from 'lucide-react';

export type ActiveTab = 'manifesto' | 'archive' | 'recall' | 'rewind' | 'profile';

interface HeaderProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onOpenSyncModal: () => void;
  isLive: boolean;
  onLogout: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
}

const TABS: { id: ActiveTab; label: string }[] = [
  { id: 'archive', label: 'Archive' },
  { id: 'recall', label: 'Recall' },
  { id: 'rewind', label: 'Rewind' },
];

const ICON_BUTTON = 'p-2.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--accent-color)]';

export const Header: React.FC<HeaderProps> = ({ activeTab, setActiveTab, onOpenSyncModal, isLive, onLogout, isDark, onToggleTheme }) => (
  <header className="sticky top-0 z-40 bg-[var(--bg-surface)] border-b border-[var(--border-color)] px-4 sm:px-6">
    <div className="max-w-6xl mx-auto flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-6 py-2">
      <button onClick={() => setActiveTab('manifesto')} title="About Remnant" className="font-logo text-2xl">Remnant</button>

      <nav className="order-last sm:order-none w-full sm:w-auto flex justify-around sm:gap-8">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            aria-current={activeTab === id ? 'page' : undefined}
            className={`py-2 border-b-2 font-semibold ${activeTab === id ? 'border-[var(--accent-color)]' : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="flex items-center">
        <button onClick={onOpenSyncModal} title={isLive ? 'Refresh orders' : 'Connect Swiggy'} aria-label={isLive ? 'Refresh orders' : 'Connect Swiggy'} className={ICON_BUTTON}><RefreshCw className="w-5 h-5" /></button>
        <button onClick={onToggleTheme} title={isDark ? 'Light theme' : 'Dark theme'} aria-label={isDark ? 'Light theme' : 'Dark theme'} className={ICON_BUTTON}>
          {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
        <button onClick={() => setActiveTab('profile')} title="Profile" aria-label="Profile" className={ICON_BUTTON}><User className="w-5 h-5" /></button>
        <button onClick={onLogout} title="Log out" aria-label="Log out" className={ICON_BUTTON}><LogOut className="w-5 h-5" /></button>
      </div>
    </div>
  </header>
);
