import { note } from './sound';

export const BEAT_SECONDS = 60 / 116;
const AHEAD_SECONDS = 0.2;
/** Four bars, each on its own chord. */
const CHORDS = [[220, 262, 330], [175, 220, 262], [262, 330, 392], [196, 247, 294]];
const TUNE = [0, 2, 1, 2, 0, 1, 2, 1];

/** Plays a loop made in the browser, and says when each beat lands. Without sound the beats still come. */
export function startParty(onBeat: (beat: number) => void) {
  let context: AudioContext | null = null;
  let out: GainNode | null = null;
  try {
    context = new AudioContext();
    out = context.createGain();
    out.gain.value = 0.6;
    out.connect(context.destination);
    void context.resume();
  } catch (error) {
    console.warn('The party has no sound:', error);
  }
  const start = performance.now() / 1000 + 0.15;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let beat = 0;

  const play = (at: number, count: number) => {
    // A page that was hidden for a while has nothing to catch up on.
    if (!context || !out || context.state !== 'running' || at < 0) return;
    const chord = CHORDS[Math.floor(count / 4) % CHORDS.length];
    note(context, { from: 150, to: 42, at, length: 0.26, volume: 0.8 }, out);
    note(context, { from: chord[0] / 2, at: at + BEAT_SECONDS / 2, length: 0.2, volume: 0.28, type: 'triangle' }, out);
    for (const half of [0, 1]) {
      note(context, { from: 7200, to: 5200, at: at + (half + 0.5) * (BEAT_SECONDS / 2), length: 0.035, volume: 0.035, type: 'square' }, out);
      note(context, { from: chord[TUNE[(count * 2 + half) % TUNE.length]] * 2, at: at + half * (BEAT_SECONDS / 2), length: 0.24, volume: 0.1, type: 'triangle' }, out);
    }
    if (count % 2) for (const from of [1700, 2300, 3100]) note(context, { from, to: from * 0.6, at, length: 0.09, volume: 0.05, type: 'square' }, out);
    if (count % 4 === 0) for (const from of chord) note(context, { from, at, length: BEAT_SECONDS * 3, volume: 0.05, type: 'sawtooth' }, out);
  };

  const plan = () => {
    const now = performance.now() / 1000;
    if (start + beat * BEAT_SECONDS < now - 1) beat = Math.ceil((now - start) / BEAT_SECONDS);
    while (start + beat * BEAT_SECONDS < now + AHEAD_SECONDS) {
      const at = start + beat * BEAT_SECONDS - now;
      const count = beat;
      play(at, count);
      const timer = setTimeout(() => {
        timers.delete(timer);
        onBeat(count);
      }, Math.max(0, at * 1000));
      timers.add(timer);
      beat += 1;
    }
  };
  plan();
  const planner = setInterval(plan, 60);

  return {
    setMuted(isMuted: boolean) {
      if (context && out) out.gain.setTargetAtTime(isMuted ? 0 : 0.6, context.currentTime, 0.03);
    },
    stop() {
      clearInterval(planner);
      timers.forEach(clearTimeout);
      void context?.close().catch(() => undefined);
    },
  };
}
