import React, { useEffect } from 'react';

interface PlayScreenProps {
  label: string;
  onClose: () => void;
  /** Extra buttons beside Close. */
  actions?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/** The orange screen every game is played on. Escape leaves it. */
export const PlayScreen: React.FC<PlayScreenProps> = ({ label, onClose, actions, className = '', children }) => {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div role="dialog" aria-modal="true" aria-label={label} className={`cover play ${className}`}>
      {children}
      <div className="bar">
        <span className="font-semibold">Remnant</span>
        <span className="bar-end">{actions}<button onClick={onClose} autoFocus>Close</button></span>
      </div>
    </div>
  );
};
