const HARD = 17;
const WITHIN_MS = 900;
const REST_MS = 3500;

/** Calls back when a phone is shaken. Phones that need permission for this never call. Returns a way to stop. */
export function onShake(callback: () => void): () => void {
  let jolts: number[] = [];
  let restUntil = 0;
  const onMotion = ({ acceleration }: DeviceMotionEvent) => {
    const force = Math.hypot(acceleration?.x ?? 0, acceleration?.y ?? 0, acceleration?.z ?? 0);
    const now = Date.now();
    if (force < HARD || now < restUntil) return;
    if (now - (jolts[jolts.length - 1] ?? 0) < 90) return;
    jolts = [...jolts.filter(at => now - at < WITHIN_MS), now];
    if (jolts.length < 3) return;
    jolts = [];
    restUntil = now + REST_MS;
    callback();
  };
  window.addEventListener('devicemotion', onMotion);
  return () => window.removeEventListener('devicemotion', onMotion);
}
