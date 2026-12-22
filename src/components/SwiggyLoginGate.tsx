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
  <div className="fixed inset-0 z-50 bg-[#050505] text-white flex flex-col items-center justify-center p-6 selection:bg-[#FF6B00] selection:text-black font-sans">
    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[650px] h-[650px] bg-[#FF6B00]/10 rounded-full blur-[140px] pointer-events-none" />

    <div className="max-w-md w-full glass-panel-archive rounded-3xl p-8 border border-white/10 space-y-8 relative z-10 bg-[#0B0B0B] shadow-2xl text-center">
      <div className="space-y-3">
        <div className="w-16 h-16 rounded-full bg-[#FF6B00]/20 border border-[#FF6B00]/40 mx-auto flex items-center justify-center text-[#FF6B00] shadow-[0_0_30px_rgba(255,107,0,0.4)] animate-pulse">
          <span className="text-2xl">●</span>
        </div>
        <h1 className="font-logo font-extrabold text-2xl text-white tracking-[0.3em] uppercase">REMNANT</h1>
        <p className="text-xs text-[#8E8E8E]">The memories behind every order.</p>
      </div>

      {loading ? (
        <p role="status" className="text-sm text-[#8E8E8E] py-6">Opening your archive…</p>
      ) : (
        <div className="space-y-4">
          {problem && (
            <p role="alert" className="text-sm text-red-400">{LOGIN_MESSAGES[problem] ?? LOGIN_MESSAGES.failed}</p>
          )}

          {problem === 'sync_error' ? (
            <button
              onClick={onRetry}
              className="w-full py-4 bg-[#FF6B00] hover:bg-[#FF9D3D] text-black font-extrabold text-sm rounded-2xl transition-all"
            >
              Load my orders again
            </button>
          ) : (
            <a
              href="/api/auth/login"
              className="w-full py-4 bg-[#FF6B00] hover:bg-[#FF9D3D] text-black font-extrabold text-sm rounded-2xl shadow-[0_0_25px_rgba(255,107,0,0.5)] flex items-center justify-center gap-2 transition-all"
            >
              <span>Log in with Swiggy</span>
              <ArrowRight className="w-4 h-4" />
            </a>
          )}

          <button
            onClick={onExploreSample}
            className="w-full py-3 text-[#FF9D3D] hover:text-white border border-white/10 hover:border-[#FF6B00]/40 text-sm rounded-2xl transition-all"
          >
            Explore with sample orders
          </button>

          <p className="text-xs text-[#8E8E8E] leading-relaxed">
            You enter your phone number and OTP on Swiggy's own page. REMNANT reads your recent Food and
            Instamart orders to show them here, and keeps only the ones you choose to save, in this browser.
          </p>
        </div>
      )}
    </div>
  </div>
);
