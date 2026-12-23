import React from 'react';
import { ArrowRight } from 'lucide-react';
import { INITIAL_ORDER_MEMORIES } from '../data/initialOrders';
import { MemoryPicture } from './MemoryPrint';

/** Sample prints for the front page: the birthday cake goes in the middle, on top. */
const PRINTS = [1, 2, 4].map(index => INITIAL_ORDER_MEMORIES[index]);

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
  <div className="fixed inset-0 z-50 overflow-y-auto bg-[var(--bg-primary)] flex flex-col items-center p-6">
    <div className="max-w-md w-full my-auto space-y-8 text-center">
      <div aria-hidden="true" className="flex justify-center pt-4">
        {PRINTS.map((memory, index) => (
          <div key={memory.id} className={`print w-36 sm:w-44 -mx-3 ${['-rotate-6 translate-y-3', 'z-10', 'rotate-6 translate-y-3'][index]}`}>
            <MemoryPicture memory={memory} className="h-32 sm:h-40 text-sm" showTitle={false} />
          </div>
        ))}
      </div>
      <div className="space-y-2">
        <h1 className="font-logo text-5xl">Remnant</h1>
        <p className="text-lg">Have the meals you remember again.</p>
      </div>

      {loading ? (
        <p role="status" className="text-sm text-[var(--text-secondary)] py-6">Opening your archive…</p>
      ) : (
        <div className="space-y-4">
          {problem && (
            <p role="alert" className="text-sm text-red-600">{LOGIN_MESSAGES[problem] ?? LOGIN_MESSAGES.failed}</p>
          )}

          {problem === 'sync_error' ? (
            <button
              onClick={onRetry}
              className="w-full py-4 bg-[var(--accent-color)] hover:bg-[var(--accent-hover)] text-white font-bold rounded-xl transition-all"
            >
              Load my orders again
            </button>
          ) : (
            <a
              href="/api/auth/login"
              className="w-full py-4 bg-[var(--accent-color)] hover:bg-[var(--accent-hover)] text-white font-bold rounded-xl flex items-center justify-center gap-2 transition-all"
            >
              <span>Log in with Swiggy</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          )}

          <button
            onClick={onExploreSample}
            className="w-full py-3 text-[var(--text-primary)] border border-[var(--border-color)] hover:border-[var(--accent-color)] rounded-xl transition-all"
          >
            Explore with sample orders
          </button>

          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            You enter your phone number and OTP on Swiggy's own page. Remnant reads your recent Food and
            Instamart orders to show them here, and keeps only the ones you choose to save, in this browser.
          </p>
        </div>
      )}
    </div>
  </div>
);
