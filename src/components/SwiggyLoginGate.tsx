import React from 'react';
import { ArrowRight } from 'lucide-react';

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
    <div className="space-y-7 max-w-lg">
      <div className="space-y-4">
        <p className="font-logo text-3xl">Remnant</p>
        <h1 className="login-title">Have the meals you remember again</h1>
      </div>

      {loading ? (
        <p role="status" className="text-base text-[var(--text-secondary)] ">Opening your archive…</p>
      ) : (
        <div className="space-y-4">
          {problem && (
            <p role="alert" className="text-base text-[var(--problem)]">{LOGIN_MESSAGES[problem] ?? LOGIN_MESSAGES.failed}</p>
          )}

          {problem === 'sync_error' ? (
            <button
              onClick={onRetry}
              className="btn w-full flex items-center justify-center gap-2"
            >
              Load my orders again
            </button>
          ) : (
            <a
              href="/api/auth/login"
              className="btn w-full flex items-center justify-center gap-2"
            >
              <span>Log in with Swiggy</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          )}

          <button
            onClick={onExploreSample}
            className="w-full py-3.5 rounded-xl border border-[#f7f3e855] bg-[#061c1866] font-semibold hover:border-[var(--accent-color)]"
          >
            Explore with sample orders
          </button>

          <p className="text-base text-[var(--text-secondary)] leading-relaxed">
            You enter your phone number and OTP on Swiggy's own page. Remnant reads your recent Food and
            Instamart orders to show them here, and keeps only the ones you choose to save, in this browser.
          </p>
        </div>
      )}
    </div>
  </div>
);
