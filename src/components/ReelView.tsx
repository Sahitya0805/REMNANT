import React, { useEffect, useRef, useState } from 'react';
import { dishFor } from '../stage/dishFor';
import { createDishStage } from '../stage/dishStage';
import { playBeat, Sound } from '../stage/sound';
import type { OrderMemory } from '../types/memory';
import { monthYear } from '../utils/dates';
import { download } from '../utils/download';
import { photosOf } from '../utils/photo';
import { headingFor } from '../utils/heading';

export interface Reel {
  title: string;
  /** Shown at the end. */
  lines: string[];
  memories: OrderMemory[];
}

const WIDTH = 720;
const HEIGHT = 1280;
const MOST_MEALS = 8;
const OPENING = 2.2;
const EACH = 1.5;
const ENDING = 3;
const INK = '#1f0d04';

const TYPES: [string, string][] = [['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'mp4'], ['video/mp4', 'mp4'], ['video/webm;codecs=vp9,opus', 'webm'], ['video/webm', 'webm']];
const recordable = () => TYPES.find(([type]) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type));

/** Up to eight meals, spread evenly over the year so it isn't all from one month. */
const highlights = (memories: OrderMemory[]) => {
  const inOrder = [...memories].sort((a, b) => a.date.localeCompare(b.date));
  if (inOrder.length <= MOST_MEALS) return inOrder;
  return Array.from({ length: MOST_MEALS }, (_, i) => inOrder[Math.round((i * (inOrder.length - 1)) / (MOST_MEALS - 1))]);
};

/** Letters rise into place one after another. */
function write(pen: CanvasRenderingContext2D, words: string, x: number, y: number, size: number, age: number, weight = 500) {
  pen.font = `${weight} ${size}px "Hanken Grotesk", sans-serif`;
  let at = x;
  [...words].forEach((letter, i) => {
    const shown = Math.min(1, Math.max(0, (age - i * 0.022) / 0.42));
    const eased = 1 - (1 - shown) ** 4;
    pen.globalAlpha = eased;
    pen.fillText(letter, at, y + (1 - eased) * size * 0.7);
    at += pen.measureText(letter).width - size * 0.03;
  });
  pen.globalAlpha = 1;
}

function fit(pen: CanvasRenderingContext2D, words: string, size: number, most: number) {
  pen.font = `500 ${size}px "Hanken Grotesk", sans-serif`;
  return Math.min(size, (size * most) / Math.max(1, pen.measureText(words).width * 0.96));
}

/** Plays the year as a short film, and records it on the way so it can be shared. */
export const ReelView: React.FC<{ reel: Reel; onClose: () => void }> = ({ reel, onClose }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [run, setRun] = useState(0);
  const [video, setVideo] = useState<File | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isOver, setIsOver] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const film = canvas.current!;
    const pen = film.getContext('2d', { alpha: false })!;
    const meals = highlights(reel.memories);
    const items = meals.map(memory => ({ dish: dishFor(memory), ...photosOf(memory) }));
    const seconds = OPENING + meals.length * EACH + ENDING;
    const endsAt = seconds - ENDING;
    let isGone = false;
    // The film keeps the stage's own time, so a slow device plays it slower instead of skipping.
    let now = 0;
    let state: 'waiting' | 'playing' | 'over' = 'waiting';
    let begin: () => void = () => undefined;
    let shown = -1;
    let isSent = false;
    let recorder: MediaRecorder | undefined;
    let sound: AudioContext | undefined;
    let stage: ReturnType<typeof createDishStage> | undefined;
    setIsOver(false);
    setIsPlaying(false);
    setVideo(null);
    setProblem(null);

    const drawing = document.createElement('canvas');
    const frame = (passed: number) => {
      if (isGone || state === 'over' || !stage) return;
      if (state === 'waiting') {
        if (!stage.isReady()) return;
        state = 'playing';
        setIsPlaying(true);
        begin();
      }
      now += passed;
      const index = Math.min(meals.length - 1, Math.max(0, Math.floor((now - OPENING) / EACH)));
      pen.drawImage(drawing, 0, 0, WIDTH, HEIGHT);
      pen.fillStyle = INK;
      write(pen, 'Remnant', 44, 78, 30, now, 600);
      if (now < OPENING) {
        write(pen, reel.title, 44, HEIGHT - 110, fit(pen, reel.title, 84, WIDTH - 88), now - 0.35);
      } else if (now < endsAt) {
        const { title } = headingFor(meals[index]);
        const age = now - OPENING - index * EACH;
        write(pen, title, 44, HEIGHT - 130, fit(pen, title, 72, WIDTH - 88), age - 0.12);
        write(pen, monthYear(meals[index].date), 44, HEIGHT - 76, 32, age - 0.3, 400);
      } else {
        const age = now - endsAt - 0.5;
        write(pen, reel.title, 44, HEIGHT / 2 - 40, fit(pen, reel.title, 84, WIDTH - 88), age);
        reel.lines.forEach((line, i) => write(pen, line, 44, HEIGHT / 2 + 34 + i * 48, Math.min(34, fit(pen, line, 34, WIDTH - 88)), age - 0.4 - i * 0.2, 400));
      }
      if (now >= OPENING && index !== shown && now < endsAt) {
        shown = index;
        if (index > 0) stage.show(items, index);
      }
      if (now >= endsAt && !isSent) {
        isSent = true;
        stage.setOrder(true, true);
      }
      if (now >= seconds) {
        state = 'over';
        stage.setAsleep(true);
        if (recorder?.state === 'recording') recorder.stop();
        setIsOver(true);
      }
    };

    const start = async () => {
      try {
        // Made right away, while the browser still counts the click that opened the film.
        sound = new AudioContext();
        void sound.resume();
      } catch (error) {
        console.warn('The film has no sound:', error);
      }
      await Promise.all(['500 80px "Hanken Grotesk"', '600 30px "Hanken Grotesk"', '400 32px "Hanken Grotesk"'].map(font => document.fonts.load(font)));
      // Every dish is fetched first, so none of them comes in late.
      await Promise.all(items.filter(item => !item.photo).flatMap(({ dish }) => [`/dishes/${dish}-tall.jpg`, `/dishes/${dish}-tall-m.webp`]).map(url => fetch(url).then(response => response.blob())));
      if (isGone) return;
      let beat: { sound: AudioContext; outs: AudioNode[] } | undefined;
      const type = recordable();
      const canRecord = type && typeof film.captureStream === 'function';
      const tracks: MediaStreamTrack[] = canRecord ? film.captureStream(30).getVideoTracks() : [];
      if (sound) {
        const outs: AudioNode[] = [];
        if (canRecord) {
          const toVideo = sound.createMediaStreamDestination();
          tracks.push(...toVideo.stream.getAudioTracks());
          outs.push(toVideo);
        }
        if (Sound.isOn()) outs.push(sound.destination);
        beat = { sound, outs };
      }
      if (canRecord) {
        const parts: Blob[] = [];
        recorder = new MediaRecorder(new MediaStream(tracks), { mimeType: type[0], videoBitsPerSecond: 6_000_000 });
        recorder.ondataavailable = ({ data }) => { if (data.size) parts.push(data); };
        recorder.onstop = () => {
          if (isGone) return;
          const kind = type[0].split(';')[0];
          setVideo(new File(parts, `remnant.${type[1]}`, { type: kind }));
        };
      }
      begin = () => {
        recorder?.start();
        if (beat) playBeat(beat.sound, beat.outs, seconds - 0.6);
      };
      stage = createDishStage(drawing, { isStill: false, size: [WIDTH, HEIGHT], onGo: () => undefined, onDrift: () => undefined, onFrame: frame });
      stage.show(items, 0);
    };
    start().catch(error => {
      console.error('The film could not play:', error);
      if (!isGone) setProblem("The film can't play in this browser.");
    });

    return () => {
      isGone = true;
      if (recorder?.state === 'recording') recorder.stop();
      stage?.dispose();
      void sound?.close().catch(() => undefined);
    };
  }, [reel, run]);

  const share = async (file: File) => {
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setProblem("Sharing didn't work here. Save the video instead.");
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={reel.title} className="cover">
      <div className="bar">
        <span className="font-semibold">Remnant</span>
        <span className="bar-end"><button onClick={onClose} autoFocus>Close</button></span>
      </div>
      <div className="page picture">
        <canvas ref={canvas} width={WIDTH} height={HEIGHT} role="img" aria-label={[reel.title, ...reel.lines].join('. ')} />
        <div className="picture-actions">
          {isOver && video && navigator.canShare?.({ files: [video] }) && <button onClick={() => void share(video)} className="line-action is-inline">Share the video</button>}
          {isOver && video && <button onClick={() => download(video, video.name)} className="link">Save the video</button>}
          {isOver && <button onClick={() => setRun(count => count + 1)} className="link">Play it again</button>}
          {!isOver && !problem && <p role="status" className="text-[var(--text-secondary)]">{!isPlaying ? 'Getting your year ready…' : recordable() ? 'You can save it as a video when it ends.' : ''}</p>}
          {problem && <p role="alert" className="text-[var(--problem)]">{problem}</p>}
        </div>
      </div>
    </div>
  );
};
