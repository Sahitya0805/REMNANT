import React, { useEffect, useRef, useState } from 'react';
import { createPile, type Ball } from '../stage/pile';
import { drawPlate, everyFrame, fitCanvas } from '../stage/plates';
import { Sound } from '../stage/sound';
import type { OrderMemory } from '../types/memory';
import { headingFor } from '../utils/heading';

const MOST_PLATES = 36;

/** Every meal falls into a pile. They can be thrown about, and tapping one opens it. */
export const PileView: React.FC<{ memories: OrderMemory[]; onOpen: (memory: OrderMemory) => void; onClose: () => void }> = ({ memories, onOpen, onClose }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [name, setName] = useState<string | null>(null);
  // The meals that were there when it opened, so a photo arriving late doesn't drop them all again.
  const [meals] = useState(() => memories.slice(0, MOST_PLATES));
  const open = useRef(onOpen);
  useEffect(() => { open.current = onOpen; });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const screen = canvas.current!;
    const pen = screen.getContext('2d')!;
    const pile = createPile();
    const plates = new Map<Ball, { picture: HTMLCanvasElement; memory: OrderMemory }>();
    const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let [width, height] = [1, 1];
    let isGone = false;
    let quietUntil = 0;

    const stopFitting = fitCanvas(screen, (w, h) => {
      [width, height] = [w, h];
      pile.resize(w, h);
    });

    // Together they cover a little over a third of the screen, however many there are.
    const usual = Math.min(150, Math.max(34, Math.sqrt((width * height * 0.4) / Math.PI / Math.max(meals.length, 4))));
    void Promise.all(meals.map(async (memory, i) => {
      const picture = await drawPlate(memory).catch(() => null);
      if (!picture || isGone) return;
      const radius = Math.min(usual * (0.8 + ((i * 7) % 10) * 0.045), width * 0.3);
      const ball: Ball = {
        x: radius + Math.random() * Math.max(1, width - radius * 2),
        y: isStill ? height * 0.1 + Math.random() * height * 0.7 : -radius - i * usual * 1.1,
        vx: isStill ? 0 : (Math.random() - 0.5) * 300,
        vy: 0,
        radius,
        angle: isStill ? 0 : (Math.random() - 0.5) * 2,
        spin: isStill ? 0 : (Math.random() - 0.5) * 6,
      };
      plates.set(ball, { picture, memory });
      pile.balls.push(ball);
    })).then(() => {
      // Without movement, they are shown already lying there.
      if (isStill) for (let i = 0; i < 240; i += 1) pile.step(0.016);
    });

    const draw = () => {
      pen.clearRect(0, 0, width, height);
      for (const ball of pile.balls) {
        pen.save();
        pen.translate(ball.x, ball.y);
        pen.beginPath();
        pen.arc(0, ball.radius * 0.06, ball.radius, 0, Math.PI * 2);
        pen.fillStyle = 'rgb(31 13 4 / 0.16)';
        pen.fill();
        pen.rotate(ball.angle);
        pen.drawImage(plates.get(ball)!.picture, -ball.radius, -ball.radius, ball.radius * 2, ball.radius * 2);
        pen.restore();
      }
    };

    const stopFrames = everyFrame(seconds => {
      const knock = pile.step(seconds);
      if (knock > 420 && performance.now() > quietUntil) {
        Sound.knock(Math.min(1, knock / 1800));
        quietUntil = performance.now() + 60;
      }
      draw();
    });

    let press: { ball?: Ball; x: number; y: number; hasMoved: boolean; pointer: number } | null = null;
    const place = (event: PointerEvent): [number, number] => {
      const box = screen.getBoundingClientRect();
      return [event.clientX - box.left, event.clientY - box.top];
    };
    const onDown = (event: PointerEvent) => {
      if (press) return;
      const [x, y] = place(event);
      const ball = pile.at(x, y);
      press = { ball, x, y, hasMoved: false, pointer: event.pointerId };
      screen.setPointerCapture(event.pointerId);
      if (ball) pile.hold(ball, x, y);
    };
    const onMove = (event: PointerEvent) => {
      const [x, y] = place(event);
      if (!press) {
        const under = event.pointerType === 'mouse' ? pile.at(x, y) : undefined;
        screen.style.cursor = under ? 'grab' : '';
        setName(under ? headingFor(plates.get(under)!.memory).title : null);
        return;
      }
      if (press.pointer !== event.pointerId) return;
      if (Math.hypot(x - press.x, y - press.y) > 8) press.hasMoved = true;
      if (press.ball) pile.hold(press.ball, x, y);
    };
    const onUp = (event: PointerEvent) => {
      if (!press || press.pointer !== event.pointerId) return;
      const { ball, x, y, hasMoved } = press;
      press = null;
      pile.hold(null);
      if (hasMoved || event.type === 'pointercancel') return;
      if (ball) open.current(plates.get(ball)!.memory);
      else {
        pile.blast(x, y, 2600);
        Sound.puff();
      }
    };
    // Phones that share it: whichever way is down, they fall that way.
    const onTilt = ({ beta, gamma }: DeviceOrientationEvent) => {
      if (beta === null || gamma === null || (beta === 0 && gamma === 0)) return;
      const [down, side] = [(beta * Math.PI) / 180, (gamma * Math.PI) / 180];
      pile.pull.x = Math.max(-1, Math.min(1, Math.sin(side) * Math.cos(down) * 1.4)) * 2200;
      // A phone lying flat would leave them floating.
      pile.pull.y = Math.abs(beta) < 12 ? 700 : Math.max(-1, Math.min(1, Math.sin(down) * 1.3)) * 2200;
    };
    screen.addEventListener('pointerdown', onDown);
    screen.addEventListener('pointermove', onMove);
    screen.addEventListener('pointerup', onUp);
    screen.addEventListener('pointercancel', onUp);
    window.addEventListener('deviceorientation', onTilt);

    return () => {
      isGone = true;
      stopFrames();
      stopFitting();
      screen.removeEventListener('pointerdown', onDown);
      screen.removeEventListener('pointermove', onMove);
      screen.removeEventListener('pointerup', onUp);
      screen.removeEventListener('pointercancel', onUp);
      window.removeEventListener('deviceorientation', onTilt);
    };
  }, [meals]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Everything you've had" className="cover play">
      <div className="play-words" aria-live="polite">
        <h1>{name ?? "Everything you've had"}</h1>
        <p>{name ? 'Tap to open it' : 'Throw them, tap one to open it, or tap a gap to blow them apart.'}</p>
      </div>
      <canvas ref={canvas} aria-hidden="true" />
      <ul className="sr-only">
        {meals.map(memory => <li key={memory.id}><button onClick={() => onOpen(memory)}>{headingFor(memory).title}</button></li>)}
      </ul>
      <div className="bar">
        <span className="font-semibold">Remnant</span>
        <span className="bar-end"><button onClick={onClose} autoFocus>Close</button></span>
      </div>
    </div>
  );
};
