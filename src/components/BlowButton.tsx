import React, { useEffect, useRef, useState } from 'react';

/** Breath across a microphone is a loud, low rumble. Talking is quieter down there. */
const RUMBLE_HZ = 160;
const LOUD = 165;
const LONG_ENOUGH_MS = 220;
const GIVE_UP_MS = 15_000;

/** Listens for someone blowing on their phone. The sound is measured here and never kept or sent. */
export const BlowButton: React.FC<{ onBlow: () => void }> = ({ onBlow }) => {
  const [state, setState] = useState<'idle' | 'asking' | 'listening' | 'blocked' | 'out'>('idle');
  const stop = useRef<() => void>(() => undefined);

  useEffect(() => () => stop.current(), []);

  if (!navigator.mediaDevices?.getUserMedia) return null;

  const listen = async () => {
    setState('asking');
    let isStopped = false;
    let stream: MediaStream | undefined;
    let context: AudioContext | undefined;
    stop.current = () => {
      isStopped = true;
      stream?.getTracks().forEach(track => track.stop());
      void context?.close().catch(() => undefined);
      stop.current = () => undefined;
    };
    try {
      // The browser's own clean-up would remove the breath.
      stream = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: false, echoCancellation: false, autoGainControl: false } });
    } catch {
      if (!isStopped) setState('blocked');
      return;
    }
    if (isStopped) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    context = new AudioContext();
    void context.resume();
    const meter = context.createAnalyser();
    meter.fftSize = 1024;
    meter.smoothingTimeConstant = 0.5;
    context.createMediaStreamSource(stream).connect(meter);
    const levels = new Uint8Array(meter.frequencyBinCount);
    const bins = Math.max(2, Math.round((RUMBLE_HZ * meter.fftSize) / context.sampleRate));
    const started = performance.now();
    let loudSince = 0;
    setState('listening');

    const check = () => {
      if (isStopped) return;
      const now = performance.now();
      meter.getByteFrequencyData(levels);
      const level = levels.subarray(1, bins + 1).reduce((sum, value) => sum + value, 0) / bins;
      if (level < LOUD) loudSince = 0;
      else loudSince ||= now;
      if (loudSince && now - loudSince > LONG_ENOUGH_MS) {
        stop.current();
        setState('out');
        onBlow();
      } else if (now - started > GIVE_UP_MS) {
        stop.current();
        setState('idle');
      } else requestAnimationFrame(check);
    };
    check();
  };

  if (state === 'out') return <p role="status">Happy birthday!</p>;
  if (state === 'blocked') return <p role="status">The microphone is blocked. Tap the cake instead.</p>;
  if (state === 'listening') return <p role="status" className="animate-pulse">Now blow on your microphone…</p>;
  return <button onClick={() => void listen()} disabled={state === 'asking'} className="link">Blow out the candles</button>;
};
