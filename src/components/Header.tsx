import React from 'react';

interface HeaderProps {
  /** Something the person should know about the orders on screen. */
  note?: string;
  /** Which memory this is, such as 3/12. Only at home. */
  count?: string;
  onHome: () => void;
  onMenu: () => void;
}

export const Header: React.FC<HeaderProps> = ({ note, count, onHome, onMenu }) => (
  <header className={`bar ${count ? 'is-over-dish' : ''}`}>
    <button onClick={onHome} className="font-semibold">Remnant</button>
    {note && <p role="status" className="bar-note">{note}</p>}
    <span className="bar-end">
      {count && <span className="tabular-nums" aria-hidden="true">{count}</span>}
      <button onClick={onMenu} aria-haspopup="dialog">Menu</button>
    </span>
  </header>
);
