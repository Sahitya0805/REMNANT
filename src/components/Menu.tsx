import React, { useEffect, useState } from 'react';
import { AskBar } from './AskBar';
import { Sound } from '../stage/sound';
import { useInstall } from '../utils/install';

interface MenuProps {
  isLive: boolean;
  isRefreshing: boolean;
  refreshFailed: boolean;
  onAsk: (query: string) => void;
  onMemories: () => void;
  onCalendar: () => void;
  onYear: () => void;
  onPick: () => void;
  onPlay: () => void;
  onAdd: () => void;
  onAbout: () => void;
  onRefresh: () => void;
  onLogout: () => void;
  onClose: () => void;
}

/** Everything that isn't the current memory, kept off the home screen. */
export const Menu: React.FC<MenuProps> = ({ isLive, isRefreshing, refreshFailed, onAsk, onMemories, onCalendar, onYear, onPick, onPlay, onAdd, onAbout, onRefresh, onLogout, onClose }) => {
  const [hasSound, setHasSound] = useState(Sound.isOn);
  const install = useInstall();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Menu" className="cover menu">
      <div className="bar">
        <span className="font-semibold">Remnant</span>
        <span className="bar-end"><button onClick={onClose} autoFocus>Close</button></span>
      </div>
      <div className="menu-body">
        <AskBar onAsk={onAsk} />
        <nav className="menu-links">
          <button onClick={onMemories}>All memories</button>
          <button onClick={onCalendar}>Calendar</button>
          <button onClick={onYear}>Your year</button>
          <button onClick={onPick}>Pick for me</button>
          <button onClick={onPlay}>Play</button>
          <button onClick={onAdd}>Add an order</button>
          <button onClick={onAbout}>About</button>
          {isLive
            ? <button onClick={onRefresh} disabled={isRefreshing}>{isRefreshing ? 'Refreshing…' : 'Refresh my orders'}</button>
            : <a href="/api/auth/login">Log in with Swiggy</a>}
          <button onClick={onLogout}>{isLive ? 'Log out' : 'Leave the samples'}</button>
        </nav>
        <div className="flex flex-wrap gap-x-8">
          <button onClick={() => { Sound.set(!hasSound); setHasSound(!hasSound); }} aria-pressed={hasSound} className="link">{hasSound ? 'Turn sound off' : 'Turn sound on'}</button>
          {install.way === 'ask' && <button onClick={install.ask} className="link">Add to your home screen</button>}
        </div>
        {install.way === 'by_hand' && <p className="text-[var(--text-secondary)]">To keep Remnant on your home screen, tap Share in Safari, then Add to Home Screen.</p>}
        {refreshFailed && <p role="alert" className="text-[var(--problem)]">Swiggy didn't respond. Please try again.</p>}
      </div>
    </div>
  );
};
