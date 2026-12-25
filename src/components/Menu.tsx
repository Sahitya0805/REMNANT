import React, { useEffect, useState } from 'react';
import { AskBar } from './AskBar';
import { Sound } from '../stage/sound';

interface MenuProps {
  isLive: boolean;
  isRefreshing: boolean;
  refreshFailed: boolean;
  onAsk: (query: string) => void;
  onMemories: () => void;
  onYear: () => void;
  onPick: () => void;
  onPile: () => void;
  onCatch: () => void;
  onAdd: () => void;
  onAbout: () => void;
  onRefresh: () => void;
  onLogout: () => void;
  onClose: () => void;
}

/** Everything that isn't the current memory, kept off the home screen. */
export const Menu: React.FC<MenuProps> = ({ isLive, isRefreshing, refreshFailed, onAsk, onMemories, onYear, onPick, onPile, onCatch, onAdd, onAbout, onRefresh, onLogout, onClose }) => {
  const [hasSound, setHasSound] = useState(Sound.isOn);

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
          <button onClick={onYear}>Your year</button>
          <button onClick={onPick}>Pick for me</button>
          <button onClick={onPile}>Drop them all</button>
          <button onClick={onCatch}>Catch your meals</button>
          <button onClick={onAdd}>Add an order</button>
          <button onClick={onAbout}>About</button>
          {isLive
            ? <button onClick={onRefresh} disabled={isRefreshing}>{isRefreshing ? 'Refreshing…' : 'Refresh my orders'}</button>
            : <a href="/api/auth/login">Log in with Swiggy</a>}
          <button onClick={onLogout}>{isLive ? 'Log out' : 'Leave the samples'}</button>
        </nav>
        <button onClick={() => { Sound.set(!hasSound); setHasSound(!hasSound); }} aria-pressed={hasSound} className="link justify-self-start">{hasSound ? 'Turn sound off' : 'Turn sound on'}</button>
        {refreshFailed && <p role="alert" className="text-[var(--problem)]">Swiggy didn't respond. Please try again.</p>}
      </div>
    </div>
  );
};
