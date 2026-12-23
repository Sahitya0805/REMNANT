import React, { useEffect, useState } from 'react';
import type { ReliveSteps } from '../ai/relive';
import type { TrackResult } from '../types/relive';

/** Swiggy asks apps not to check more than every 10 seconds. */
const CHECK_EVERY_MS = 15_000;

/** Shows where a food order is, while this screen is open. */
export const OrderTracker: React.FC<{ orderId: string; track: ReliveSteps['track'] }> = ({ orderId, track }) => {
  const [progress, setProgress] = useState<TrackResult | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isCurrent = true;
    const check = async () => {
      let isFinished = false;
      try {
        const latest = await track(orderId);
        if (!isCurrent) return;
        isFinished = latest.isFinished;
        if (latest.title) setProgress(latest);
      } catch {
        // Keep showing the last known progress, and try again.
      }
      if (isCurrent && !isFinished) timer = setTimeout(() => void check(), CHECK_EVERY_MS);
    };
    void check();
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [orderId, track]);

  if (!progress) return null;
  return (
    <div role="status" className="space-y-2 text-left border-t border-dashed border-[var(--border-color)] pt-4">
      <p className="flex justify-between gap-4 font-bold"><span>{progress.title}</span><span>{progress.eta}</span></p>
      {progress.detail && <p className="text-base text-[var(--text-secondary)]">{progress.detail}</p>}
      {progress.percent !== undefined && (
        <div className="h-2 rounded-full bg-[var(--border-color)] overflow-hidden">
          <div className="h-full bg-[var(--accent-color)] transition-[width] duration-700" style={{ width: `${progress.percent}%` }} />
        </div>
      )}
    </div>
  );
};
