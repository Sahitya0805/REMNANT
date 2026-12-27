import { useSyncExternalStore } from 'react';

interface InstallEvent extends Event {
  prompt: () => Promise<unknown>;
}

/** Kept from the moment the page loads, because browsers offer it once and early. */
let offer: InstallEvent | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach(listener => listener());

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  offer = event as InstallEvent;
  tell();
});
window.addEventListener('appinstalled', () => {
  offer = null;
  tell();
});

const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
/** Only iPhones and iPads need telling how: Safari has no way to ask from the page. */
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export function useInstall(): { way: 'ask' | 'by_hand' | null; ask: () => void } {
  const current = useSyncExternalStore(listener => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, () => offer);
  return {
    way: isInstalled() ? null : current ? 'ask' : isApple() ? 'by_hand' : null,
    ask: () => {
      void current?.prompt();
      offer = null;
      tell();
    },
  };
}
