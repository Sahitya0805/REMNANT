import React, { useEffect, useRef, useState } from 'react';
import { drawPlate, everyFrame, fitCanvas } from '../../stage/plates';
import type { OrderMemory } from '../../types/memory';
import { monthYear } from '../../utils/dates';
import { headingFor } from '../../utils/heading';
import { PlayScreen } from './PlayScreen';

const MOST = 40;
/** Distances are in screen widths of tunnel. */
const GAP = 1.5;
const FAR = 11;
const NEAR = 0.12;
const RING = 0.8;
/** Close shades, so rings rushing past never flash. */
const SHADES = ['#ff5200', '#ff6a1f'];
const INK = '#1f0d04';

const bend = (z: number) => [Math.sin(z * 0.31) * 0.75 + Math.sin(z * 0.13) * 0.5, Math.cos(z * 0.23) * 0.45];

/** A winding tunnel with the latest meal first and older ones further in. It goes round and round. */
export const FlyView: React.FC<{ memories: OrderMemory[]; onOpen: (memory: OrderMemory) => void; onClose: () => void }> = ({ memories, onOpen, onClose }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [meals] = useState(() => memories.slice(0, MOST));
  const [near, setNear] = useState(0);
  const open = useRef(onOpen);
  useEffect(() => { open.current = onOpen; });

  useEffect(() => {
    const screen = canvas.current!;
    const pen = screen.getContext('2d')!;
    const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const length = Math.max(meals.length * GAP, FAR + 2);
    const cruise = isStill ? 0 : 1.05;
    let [width, height] = [1, 1];
    const stopFitting = fitCanvas(screen, (w, h) => { [width, height] = [w, h]; });
    const pictures = new Map<number, HTMLCanvasElement>();
    meals.forEach((memory, i) => void drawPlate(memory).then(picture => pictures.set(i, picture)).catch(() => undefined));
    const dust = Array.from({ length: 90 }, (_, i) => ({ z: (i / 90) * FAR, turn: i * 2.4, far: 0.55 + ((i * 29) % 40) / 50 }));

    let at = isStill ? 0 : -2.5;
    let speed = isStill ? 0 : 5;
    let shown = 0;
    let drawn: { index: number; x: number; y: number; radius: number }[] = [];
    let press: { x: number; y: number; last: number; hasMoved: boolean } | null = null;
    const look = [0, 0];
    const wanted = [0, 0];

    const place = (z: number, x = 0, y = 0) => {
      const ahead = z - at;
      const [bx, by] = bend(z);
      const [cx, cy] = bend(at);
      const [tx, ty] = bend(at + 0.6);
      const scale = (Math.min(width, height) * 0.62) / ahead;
      // It looks where the tunnel is going, and a little towards the finger.
      return {
        x: width / 2 + (bx - cx - (tx - cx) * ahead * 1.1 + x - look[0] * 0.35) * scale,
        y: height / 2 + (by - cy - (ty - cy) * ahead * 1.1 + y - look[1] * 0.3) * scale,
        scale,
      };
    };

    const draw = () => {
      const first = Math.ceil((at + NEAR) / RING);
      pen.fillStyle = SHADES[Math.abs(first - 1) % 2];
      pen.fillRect(0, 0, width, height);
      for (let i = first; i * RING < at + FAR; i += 1) {
        const { x, y, scale } = place(i * RING);
        pen.beginPath();
        for (let k = 0; k <= 40; k += 1) {
          const turn = (k / 40) * Math.PI * 2;
          const r = (1.15 + Math.sin(turn * 3 + i) * 0.09 + Math.sin(turn * 5 - i * 2) * 0.05) * scale;
          pen.lineTo(x + Math.cos(turn) * r, y + Math.sin(turn) * r);
        }
        pen.fillStyle = SHADES[i % 2 === 0 ? 0 : 1];
        pen.fill();
      }
      const end = place(at + FAR);
      const glow = pen.createRadialGradient(end.x, end.y, 0, end.x, end.y, Math.min(width, height) * 0.24);
      glow.addColorStop(0, 'rgb(255 255 255 / 0.95)');
      glow.addColorStop(1, 'rgb(255 255 255 / 0)');
      pen.fillStyle = glow;
      pen.fillRect(0, 0, width, height);

      pen.strokeStyle = '#fff';
      pen.lineCap = 'round';
      for (const { z, turn, far } of dust) {
        const depth = at + NEAR + ((((z - at) % FAR) + FAR) % FAR);
        const [x, y] = [Math.cos(turn) * far, Math.sin(turn) * far];
        const a = place(depth, x, y);
        const b = place(depth + 0.03 + Math.abs(speed) * 0.05, x, y);
        pen.globalAlpha = Math.min(0.8, (FAR + at - depth) / FAR);
        pen.lineWidth = Math.min(5, a.scale * 0.006);
        pen.beginPath();
        pen.moveTo(a.x, a.y);
        pen.lineTo(b.x, b.y);
        pen.stroke();
      }

      // Far ones first, so near ones cover them.
      drawn = [];
      const from = Math.floor((at + NEAR) / GAP);
      for (let i = Math.floor((at + FAR) / GAP); i >= from; i -= 1) {
        const ahead = i * GAP - at;
        if (ahead < NEAR) continue;
        const index = ((i % meals.length) + meals.length) % meals.length;
        const fade = Math.min(1, (FAR - ahead) / 3) * Math.min(1, (ahead - NEAR) / 0.35);
        const month = monthYear(meals[index].date);
        if (index === 0 || month !== monthYear(meals[index - 1].date)) {
          const words = place(i * GAP - 0.35, 0, -0.62);
          pen.globalAlpha = Math.max(0, fade * Math.min(1, (ahead - 0.45) / 0.6) * Math.min(1, (6 - ahead) / 2));
          pen.fillStyle = INK;
          pen.font = `600 ${Math.min(900, words.scale * 0.3)}px "Hanken Grotesk", sans-serif`;
          pen.textAlign = 'center';
          pen.fillText(month, words.x, words.y);
        }
        const picture = pictures.get(index);
        if (!picture) continue;
        const { x, y, scale } = place(i * GAP, Math.cos(i * 2.2) * 0.46, Math.sin(i * 2.2) * 0.3 + 0.1);
        const radius = scale * 0.33;
        pen.globalAlpha = fade;
        pen.save();
        pen.translate(x, y);
        pen.rotate(Math.sin(i * 5 + ahead * 0.5) * 0.35);
        pen.drawImage(picture, -radius, -radius, radius * 2, radius * 2);
        pen.restore();
        if (fade > 0.35) drawn.push({ index, x, y, radius });
      }
      pen.globalAlpha = 1;
      // The words name the meal just ahead.
      const next = ((Math.ceil((at + 0.7) / GAP) % meals.length) + meals.length) % meals.length;
      if (next !== shown) {
        shown = next;
        setNear(next);
      }
    };

    const stopFrames = everyFrame(seconds => {
      if (!press) speed += (cruise - speed) * Math.min(1, seconds * 1.3);
      at += speed * seconds;
      // Both the bends and the meals carry on, so nothing jumps when it comes round.
      if (Math.abs(at) > length * 400) at %= length;
      look.forEach((now, i) => { look[i] = now + (wanted[i] - now) * Math.min(1, seconds * 3); });
      draw();
    });

    const under = (x: number, y: number) => drawn.findLast(plate => Math.hypot(plate.x - x, plate.y - y) < Math.max(24, plate.radius));
    const onDown = (event: PointerEvent) => {
      press = { x: event.clientX, y: event.clientY, last: event.clientY, hasMoved: false };
      speed = 0;
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') {
        wanted[0] = (event.clientX / width) * 2 - 1;
        wanted[1] = (event.clientY / height) * 2 - 1;
        screen.style.cursor = under(event.clientX, event.clientY) ? 'pointer' : '';
      }
      if (!press) return;
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 8) press.hasMoved = true;
      // Pulling down flies on, and pushing up goes back.
      const by = event.clientY - press.last;
      press.last = event.clientY;
      if (press.hasMoved) {
        at += (by / height) * 5;
        speed = Math.max(-14, Math.min(14, speed * 0.6 + by * 0.45));
      }
    };
    const onUp = (event: PointerEvent) => {
      if (!press) return;
      const { hasMoved } = press;
      press = null;
      if (hasMoved || event.type === 'pointercancel') return;
      const plate = under(event.clientX, event.clientY);
      if (plate) open.current(meals[plate.index]);
      else if (!isStill) speed = 9;
    };
    const onWheel = (event: WheelEvent) => {
      if (isStill) at += event.deltaY * 0.003;
      else speed = Math.max(-14, Math.min(14, speed + event.deltaY * 0.025));
    };
    const onKey = (event: KeyboardEvent) => {
      const way = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[event.key];
      if (!way) return;
      if (isStill) at += way * GAP;
      else speed = way * 6;
    };
    screen.addEventListener('pointerdown', onDown);
    screen.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', onKey);
    return () => {
      stopFrames();
      stopFitting();
      screen.removeEventListener('pointerdown', onDown);
      screen.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', onKey);
    };
  }, [meals]);

  const { title, line } = headingFor(meals[near]);
  return (
    <PlayScreen label="Fly through your meals" onClose={onClose}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="fly-words">
        <button onClick={() => onOpen(meals[near])}><b>{title}</b><span>{line}</span></button>
        <p>Pull down or scroll to go faster. Tap a dish to open it.</p>
      </div>
    </PlayScreen>
  );
};
