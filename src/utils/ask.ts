import { useSyncExternalStore } from 'react';

export class SignedOutError extends Error {}
/** Swiggy limits how often one person's account can ask, and wants a pause. Nothing was done. */
export class BusyError extends Error {}
/** Swiggy failed, with whatever it said about why. */
export class SwiggyDownError extends Error {
  readonly reason?: string;
  constructor(reason?: string) {
    super('Swiggy did not answer');
    this.reason = reason;
  }
}

async function readReason(response: Response): Promise<string | undefined> {
  const { status, detail } = await response.json().catch(() => ({})) as { status?: number; detail?: string };
  return detail ?? (status ? `error ${status}` : undefined);
}

/** How long to wait before each new try, in seconds, when Swiggy doesn't say. */
const BREAKS = [6, 12, 20];
const LONGEST_BREAK = 45;

let waiting = 0;
const listeners = new Set<() => void>();
const changeWaiting = (by: number) => {
  waiting += by;
  listeners.forEach(listener => listener());
};
const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/** Whether something on screen is waiting for Swiggy's limit to pass. */
export const useIsWaitingForSwiggy = () => useSyncExternalStore(listen, () => waiting > 0);

const pause = (seconds: number) => new Promise<void>(resolve => { setTimeout(resolve, seconds * 1000); });

async function takeBreak(seconds: number) {
  changeWaiting(1);
  await pause(seconds);
  changeWaiting(-1);
}

interface AskOptions {
  /** What to send. Without it, this is a plain read. */
  body?: unknown;
  /** Only for requests that change nothing: tries again after a dropped connection or Swiggy's limit. */
  canRepeat?: boolean;
}

/** Asks one of Remnant's own addresses under /api, and answers with its JSON. */
export async function ask<T>(url: string, { body, canRepeat = false }: AskOptions = {}): Promise<T> {
  let breaks = 0;
  let drops = 0;
  for (;;) {
    const started = Date.now();
    const response = await fetch(url, body === undefined ? undefined : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).catch((error: Error) => error);

    if (response instanceof Error || response.status >= 500) {
      // A long wait that ended in nothing would most likely do so again.
      if (!canRepeat || drops > 0 || !navigator.onLine || Date.now() - started > 15_000) throw response instanceof Error ? response : new SwiggyDownError(await readReason(response));
      drops += 1;
      await pause(1);
      continue;
    }
    if (response.status === 401) throw new SignedOutError('Signed out of Swiggy');
    if (response.status === 429) {
      const { seconds } = await response.json().catch(() => ({})) as { seconds?: number };
      if (!canRepeat || breaks === BREAKS.length) throw new BusyError('Swiggy asked for a break');
      await takeBreak(Math.min(seconds || BREAKS[breaks], LONGEST_BREAK));
      breaks += 1;
      continue;
    }
    if (!response.ok) throw new Error(`${url} failed (${response.status})`);
    return await response.json() as T;
  }
}
