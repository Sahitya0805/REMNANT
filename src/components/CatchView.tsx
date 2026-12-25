import React, { useEffect, useRef, useState } from 'react';
import { drawPlate, everyFrame, fitCanvas } from '../stage/plates';
import { Sound } from '../stage/sound';
import type { OrderMemory } from '../types/memory';

const BEST_KEY = 'remnant_best_stack';
const LIVES = 3;
/** How many caught plates stay in view under the top one. */
const SHOWN = 7;
const INK = '#1f0d04';

const readBest = () => Number(localStorage.getItem(BEST_KEY)) || 0;

interface Falling { x: number; y: number; vy: number; angle: number; spin: number; picture: HTMLCanvasElement }
interface Crumb { x: number; y: number; vx: number; vy: number; age: number; size: number }

/** A small game: the person's own meals fall, and each one caught lands on a stack that sways more as it grows. */
export const CatchView: React.FC<{ memories: OrderMemory[]; onClose: () => void }> = ({ memories, onClose }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [meals] = useState(() => memories.slice(0, 14));
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(LIVES);
  const [best, setBest] = useState(readBest);
  const isOver = lives <= 0;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const screen = canvas.current!;
    const pen = screen.getContext('2d')!;
    let [width, height] = [1, 1];
    const stopFitting = fitCanvas(screen, (w, h) => { [width, height] = [w, h]; });
    let pictures: HTMLCanvasElement[] = [];
    void Promise.all(meals.map(memory => drawPlate(memory).catch(() => null))).then(all => {
      pictures = all.filter(picture => picture !== null);
    });

    const falling: Falling[] = [];
    const caught: { picture: HTMLCanvasElement; off: number }[] = [];
    const crumbs: Crumb[] = [];
    const keys = new Set<string>();
    let hand = width / 2;
    let wanted = width / 2;
    let speed = 0;
    let sway = 0;
    let swaySpeed = 0;
    let squash = 0;
    let time = 0;
    let nextAt = 0.4;
    let count = 0;
    let left = LIVES;
    let shake = 0;

    const size = () => Math.min(64, Math.max(40, width * 0.095));
    const layer = () => size() * 0.46;
    const top = () => height - 46 - layer() * (Math.min(caught.length, SHOWN) + 0.6);
    /** Higher plates lean further. */
    const leanAt = (level: number) => sway * (level / SHOWN) ** 1.4 * size() * 2.4;

    const drop = () => {
      const r = size();
      const last = falling[falling.length - 1]?.x ?? wanted;
      // Never further than a quick hand can go.
      const reach = Math.min(width * 0.42, 380);
      const x = Math.max(r, Math.min(width - r, last + (Math.random() * 2 - 1) * reach));
      const picture = pictures[Math.floor(Math.random() * pictures.length)];
      falling.push({ x, y: -r, vy: height * Math.min(0.95, 0.34 + count * 0.014), angle: Math.random() * 6, spin: (Math.random() - 0.5) * 5, picture });
    };

    const splash = (x: number, y: number, many: number) => {
      for (let i = 0; i < many; i += 1) crumbs.push({ x, y, vx: (Math.random() - 0.5) * 620, vy: -Math.random() * 520, age: 0, size: 3 + Math.random() * 6 });
    };

    const step = (seconds: number) => {
      const moved = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
      wanted = Math.max(size(), Math.min(width - size(), wanted + moved * width * 1.1 * seconds));
      const before = hand;
      hand += (wanted - hand) * Math.min(1, seconds * 16);
      const now = seconds ? (hand - before) / seconds : 0;
      // The stack is left behind when the hand moves, then swings back.
      swaySpeed += (-(now - speed) * 0.0045 - sway * 60 * seconds - swaySpeed * 2.6 * seconds);
      speed = now;
      sway = Math.max(-1.2, Math.min(1.2, sway + swaySpeed * seconds));
      squash *= Math.exp(-9 * seconds);
      shake *= Math.exp(-8 * seconds);
      crumbs.forEach(crumb => {
        crumb.age += seconds;
        crumb.vy += 1500 * seconds;
        crumb.x += crumb.vx * seconds;
        crumb.y += crumb.vy * seconds;
      });
      while (crumbs.length && crumbs[0].age > 1.1) crumbs.shift();
      if (left <= 0 || !pictures.length) return;
      time += seconds;
      if (time > nextAt) {
        drop();
        nextAt = time + Math.max(0.5, 1.25 - count * 0.022);
      }
      for (let i = falling.length - 1; i >= 0; i -= 1) {
        const plate = falling[i];
        const was = plate.y;
        plate.vy += height * 0.28 * seconds;
        plate.y += plate.vy * seconds;
        plate.angle += plate.spin * seconds;
        const line = top();
        const off = plate.x - (hand + leanAt(Math.min(caught.length, SHOWN)));
        if (was <= line && plate.y >= line && Math.abs(off) < size() * 1.25) {
          falling.splice(i, 1);
          caught.push({ picture: plate.picture, off: Math.max(-1, Math.min(1, off / size())) * 0.35 });
          count += 1;
          squash = 1;
          swaySpeed += (off / size()) * 1.5;
          splash(plate.x, line, 9);
          setScore(count);
          Sound.catch(count);
        } else if (plate.y > height + size()) {
          falling.splice(i, 1);
          left -= 1;
          shake = 1;
          splash(plate.x, height - 6, 16);
          setLives(left);
          Sound.smash();
          if (left <= 0) {
            if (count > readBest()) localStorage.setItem(BEST_KEY, String(count));
            setBest(readBest());
          }
        }
      }
    };

    /** A plate seen from the side, with its picture lying on it. */
    const drawFlat = (picture: HTMLCanvasElement, x: number, y: number, turn: number) => {
      const r = size();
      pen.save();
      pen.translate(x, y);
      pen.rotate(turn);
      pen.scale(1 + squash * 0.08, 0.44 * (1 - squash * 0.22));
      pen.beginPath();
      pen.arc(0, r * 0.24, r, 0, Math.PI * 2);
      pen.fillStyle = 'rgb(31 13 4 / 0.28)';
      pen.fill();
      pen.drawImage(picture, -r, -r, r * 2, r * 2);
      pen.restore();
    };

    const draw = () => {
      pen.clearRect(0, 0, width, height);
      pen.save();
      pen.translate(Math.sin(time * 90) * shake * 9, 0);
      const base = height - 46;
      pen.fillStyle = INK;
      pen.beginPath();
      pen.roundRect(hand - size() * 1.15, base, size() * 2.3, 10, 5);
      pen.fill();
      caught.slice(-SHOWN).forEach(({ picture, off }, i) => {
        drawFlat(picture, hand + off * size() + leanAt(i + 1), base - layer() * (i + 0.55), sway * (i / SHOWN) * 0.5);
      });
      for (const plate of falling) {
        const r = size();
        pen.save();
        pen.translate(plate.x, plate.y);
        pen.rotate(plate.angle);
        pen.drawImage(plate.picture, -r, -r, r * 2, r * 2);
        pen.restore();
      }
      pen.fillStyle = '#fff';
      for (const crumb of crumbs) {
        pen.globalAlpha = Math.max(0, 1 - crumb.age);
        pen.beginPath();
        pen.arc(crumb.x, crumb.y, crumb.size, 0, Math.PI * 2);
        pen.fill();
      }
      pen.restore();
    };

    const stopFrames = everyFrame(seconds => {
      step(seconds);
      draw();
    });

    const follow = (event: PointerEvent) => { wanted = Math.max(size(), Math.min(width - size(), event.clientX - screen.getBoundingClientRect().left)); };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (event.type === 'keydown') keys.add(event.key);
      else keys.delete(event.key);
    };
    window.addEventListener('pointermove', follow);
    window.addEventListener('pointerdown', follow);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    return () => {
      stopFrames();
      stopFitting();
      window.removeEventListener('pointermove', follow);
      window.removeEventListener('pointerdown', follow);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
    };
  }, [meals, round]);

  const again = () => {
    setScore(0);
    setLives(LIVES);
    setRound(last => last + 1);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Catch your meals" className="cover play">
      <div className="play-words">
        <h1 key={score} className={score ? 'play-score' : ''}>{score || 'Catch your meals'}</h1>
        {isOver ? (
          <>
            <p role="status">You stacked {score} {score === 1 ? 'plate' : 'plates'}. {score > 0 && score >= best ? "That's your best." : `Your best is ${best}.`}</p>
            <button onClick={again} className="line-action is-inline" autoFocus>Play again</button>
          </>
        ) : (
          <p>{score === 0 ? 'Move left and right to stack them. You can drop two.' : `${lives - 1} ${lives === 2 ? 'miss' : 'misses'} left`}</p>
        )}
      </div>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="bar">
        <span className="font-semibold">Remnant</span>
        <span className="bar-end"><button onClick={onClose}>Close</button></span>
      </div>
    </div>
  );
};
