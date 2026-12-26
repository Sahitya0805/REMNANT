const KEY = 'remnant_sound';

let context: AudioContext | null = null;
let isOn = localStorage.getItem(KEY) === 'on';

/** Browsers allow sound only after a touch, so this waits until something first makes a noise. */
const audio = () => {
  if (!isOn) return null;
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume();
  return context;
};

export function note(ctx: AudioContext, { from, to = from, at = 0, length, volume, type = 'sine' }: { from: number; to?: number; at?: number; length: number; volume: number; type?: OscillatorType }, out: AudioNode = ctx.destination) {
  const start = ctx.currentTime + at;
  const wave = ctx.createOscillator();
  const level = ctx.createGain();
  wave.type = type;
  wave.frequency.setValueAtTime(from, start);
  wave.frequency.exponentialRampToValueAtTime(to, start + length);
  level.gain.setValueAtTime(volume, start);
  level.gain.exponentialRampToValueAtTime(0.0001, start + length);
  wave.connect(level).connect(out);
  wave.start(start);
  wave.stop(start + length);
}

function air(ctx: AudioContext, { from, to, length, volume }: { from: number; to: number; length: number; volume: number }) {
  const noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = (Math.random() * 2 - 1) * Math.sin((i / samples.length) * Math.PI);
  const source = ctx.createBufferSource();
  source.buffer = noise;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 0.8;
  band.frequency.setValueAtTime(from, ctx.currentTime);
  band.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + length);
  const level = ctx.createGain();
  level.gain.value = volume;
  source.connect(band).connect(level).connect(ctx.destination);
  source.start();
}

/** Short sounds made in the browser. Silent until the person turns sound on. */
export const Sound = {
  isOn: () => isOn,
  set(on: boolean) {
    isOn = on;
    localStorage.setItem(KEY, on ? 'on' : 'off');
    if (on) Sound.pop();
  },
  slide() {
    const ctx = audio();
    if (ctx) air(ctx, { from: 300, to: 1400, length: 0.38, volume: 0.25 });
  },
  pop() {
    const ctx = audio();
    if (!ctx) return;
    note(ctx, { from: 190, to: 620, length: 0.12, volume: 0.28 });
    air(ctx, { from: 1800, to: 500, length: 0.2, volume: 0.12 });
  },
  smash() {
    const ctx = audio();
    if (!ctx) return;
    air(ctx, { from: 5200, to: 1500, length: 0.32, volume: 0.35 });
    [2100, 2900, 3700, 1700].forEach((from, i) => note(ctx, { from, to: from * 0.8, at: i * 0.035, length: 0.22, volume: 0.07, type: 'triangle' }));
  },
  /** Two plates touching. */
  knock(force: number) {
    const ctx = audio();
    if (ctx) note(ctx, { from: 520 + Math.random() * 380, to: 300, length: 0.07, volume: 0.03 + force * 0.12, type: 'triangle' });
  },
  /** Each plate on the stack rings a little higher. */
  catch(count: number) {
    const ctx = audio();
    if (ctx) note(ctx, { from: 330 * 2 ** ([0, 2, 4, 7, 9][count % 5] / 12 + Math.floor((count % 15) / 5)), length: 0.35, volume: 0.16, type: 'triangle' });
  },
  tick() {
    const ctx = audio();
    if (ctx) note(ctx, { from: 1300, to: 900, length: 0.035, volume: 0.09, type: 'triangle' });
  },
  puff() {
    const ctx = audio();
    if (ctx) air(ctx, { from: 900, to: 220, length: 0.7, volume: 0.4 });
  },
  cheer() {
    const ctx = audio();
    if (ctx) [523, 659, 784, 1047].forEach((from, i) => note(ctx, { from, at: i * 0.09, length: 0.55, volume: 0.13, type: 'triangle' }));
  },
};

/** A light beat for the year video, played aloud and into the recording. */
export function playBeat(ctx: AudioContext, outs: AudioNode[], seconds: number) {
  const mix = ctx.createGain();
  mix.gain.value = 0.7;
  outs.forEach(out => mix.connect(out));
  const beat = 0.5;
  const tune = [392, 494, 587, 494, 440, 523, 659, 523];
  for (let at = 0, i = 0; at < seconds; at += beat, i += 1) {
    note(ctx, { from: 130, to: 42, at, length: 0.24, volume: 0.55 }, mix);
    note(ctx, { from: tune[i % tune.length], at: at + beat / 2, length: 0.3, volume: 0.12, type: 'triangle' }, mix);
    if (i % 2) note(ctx, { from: tune[(i + 2) % tune.length] * 2, at, length: 0.16, volume: 0.06, type: 'triangle' }, mix);
  }
}
