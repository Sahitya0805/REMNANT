import React from 'react';

const LOGIN_MESSAGES: Record<string, string> = {
  denied: 'Swiggy login was cancelled.',
  expired: 'That login expired. Please try again.',
  failed: 'Swiggy could not finish the login. Please try again.',
  unavailable: 'Swiggy login is unavailable right now. Please try again shortly.',
  unsupported_host: 'Swiggy login only works on remnant-teal.vercel.app.',
  sync_error: "You're logged in, but Swiggy didn't return your orders. Please try again.",
};

interface SwiggyLoginGateProps {
  loading: boolean;
  problem: string | null;
  onRetry: () => void;
  onExploreSample: () => void;
}

export const SwiggyLoginGate: React.FC<SwiggyLoginGateProps> = ({ loading, problem, onRetry, onExploreSample }) => (
  <div className="login">
    <p className="bar is-over-dish"><span className="font-semibold">Remnant</span></p>
    <div className="login-words">
      <h1>Have the meals you remember again</h1>
      {!loading && !problem && (
        <p>You log in on Swiggy's own page. Remnant shows your recent orders and keeps only the ones you save, in this browser.</p>
      )}
    </div>
    <div className="login-actions">
      {loading ? <p role="status">Opening your memories…</p> : (
        <>
          {problem && <p role="alert" className="login-problem">{LOGIN_MESSAGES[problem] ?? LOGIN_MESSAGES.failed}</p>}
          {problem === 'sync_error'
            ? <button onClick={onRetry} className="line-action is-inline">Load my orders again</button>
            : <a href="/api/auth/login" className="line-action is-inline">Log in with Swiggy</a>}
          <button onClick={onExploreSample} className="link">Explore with sample orders</button>
        </>
      )}
    </div>
  </div>
);
