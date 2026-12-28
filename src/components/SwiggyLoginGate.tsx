import React from 'react';
import { useIsWaitingForSwiggy } from '../utils/ask';

const LOGIN_MESSAGES: Record<string, string> = {
  denied: 'Swiggy login was cancelled.',
  expired: 'That login expired. Please try again.',
  failed: 'Swiggy could not finish the login. Please try again.',
  unavailable: 'Swiggy login is unavailable right now. Please try again shortly.',
  unsupported_host: 'Swiggy login only works on remnant-teal.vercel.app.',
  sync_error: "Swiggy didn't return your orders. Load them again, or log in again if that doesn't help.",
  busy: 'Swiggy limits how often you can ask. Wait a few minutes, then load your orders again.',
};

interface SwiggyLoginGateProps {
  loading: boolean;
  problem: string | null;
  /** What Swiggy said about the problem. */
  reason?: string;
  onRetry: () => void;
  onExploreSample: () => void;
}

export const SwiggyLoginGate: React.FC<SwiggyLoginGateProps> = ({ loading, problem, reason, onRetry, onExploreSample }) => {
  const isWaiting = useIsWaitingForSwiggy();
  const isLoggedIn = !loading && (problem === 'sync_error' || problem === 'busy');
  return (
    <div className="login">
      <p className="bar is-over-dish"><span className="font-semibold">Remnant</span></p>
      <div className="login-words">
        <h1>{isLoggedIn ? "You're logged in" : 'Have the meals you remember again'}</h1>
        {!loading && problem && <p role="alert" className="login-problem">{LOGIN_MESSAGES[problem] ?? LOGIN_MESSAGES.failed}{problem === 'sync_error' && reason && ` Swiggy said: ${reason}.`}</p>}
        {!loading && !problem && (
          <p>You log in on Swiggy's own page. Remnant shows your recent orders and keeps only the ones you save, in this browser.</p>
        )}
      </div>
      <div className="login-actions">
        {loading ? <p role="status">{isWaiting ? 'Swiggy is busy. Trying again in a moment.' : 'Opening your memories…'}</p> : (
          <>
            {isLoggedIn
              ? <button onClick={onRetry} className="line-action is-inline">Load my orders again</button>
              : <a href="/api/auth/login" className="line-action is-inline">Log in with Swiggy</a>}
            <div className="login-others">
              {isLoggedIn && <a href="/api/auth/login" className="link">Log in again</a>}
              <button onClick={onExploreSample} className="link">{isLoggedIn ? 'See samples' : 'Explore with sample orders'}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
