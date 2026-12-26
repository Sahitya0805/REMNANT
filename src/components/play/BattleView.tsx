import React, { useEffect, useRef, useState } from 'react';
import { drawPlate, everyFrame, fitCanvas } from '../../stage/plates';
import { drawSmashed, smash } from '../../stage/smash';
import { Sound } from '../../stage/sound';
import type { OrderMemory } from '../../types/memory';
import { headingFor } from '../../utils/heading';
import { shuffled } from '../../utils/shuffled';
import { PlayScreen } from './PlayScreen';

const MOST = 8;
const FIGHT_SECONDS = 1.05;
const WHITE = '#fff';
const ORANGE = '#ff5200';

interface Fight { winner: 0 | 1; at: number; pieces: ReturnType<typeof smash> }

/** Dishes meet two at a time. The one not picked goes to pieces, and the last one standing can be ordered. */
export const BattleView: React.FC<{ memories: OrderMemory[]; onOrder: (memory: OrderMemory) => void; onClose: () => void }> = ({ memories, onOrder, onClose }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [start] = useState(() => shuffled(memories).slice(0, MOST));
  // The first two fight, and the winner goes to the back of the line.
  const [line, setLine] = useState(start);
  const [isFighting, setIsFighting] = useState(false);
  const fight = useRef<Fight | null>(null);
  const shown = useRef({ line, since: 0 });
  const champion = line.length === 1 ? line[0] : null;

  useEffect(() => { shown.current = { line, since: performance.now() }; }, [line]);

  useEffect(() => {
    const screen = canvas.current!;
    const pen = screen.getContext('2d')!;
    const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let [width, height] = [1, 1];
    const stopFitting = fitCanvas(screen, (w, h) => { [width, height] = [w, h]; });
    const plates = new Map<string, HTMLCanvasElement>();
    start.forEach(memory => void drawPlate(memory, 560).then(picture => plates.set(memory.id, picture)).catch(() => undefined));
    const crumbs = Array.from({ length: 46 }, (_, i) => ({ turn: i * 2.4, far: 0.5 + ((i * 37) % 50) / 50, size: 3 + (i % 5) * 2.2 }));

    const drawOne = (picture: HTMLCanvasElement | undefined, x: number, y: number, size: number, angle: number) => {
      if (!picture) return;
      pen.save();
      pen.translate(x, y);
      pen.beginPath();
      pen.arc(0, size * 0.035, size / 2, 0, Math.PI * 2);
      pen.fillStyle = 'rgb(31 13 4 / 0.2)';
      pen.fill();
      pen.rotate(angle);
      pen.drawImage(picture, -size / 2, -size / 2, size, size);
      pen.restore();
    };

    return [everyFrame(() => {
      const now = performance.now() / 1000;
      const { line: [left, right], since } = shown.current;
      const age = now - since / 1000;
      const isTall = height > width;
      const current = fight.current;
      const over = current ? Math.min(1, (now - current.at) / FIGHT_SECONDS) : 0;
      const middle = [width / 2, height * (isTall ? 0.5 : 0.52)];

      if (!right) {
        // The champion, with rays behind it.
        pen.fillStyle = ORANGE;
        pen.fillRect(0, 0, width, height);
        const size = Math.min(width * 0.72, height * 0.5) * (isStill ? 1 : 1 + Math.exp(-age * 5) * Math.cos(age * 18) * 0.35);
        const reach = Math.hypot(width, height);
        pen.fillStyle = 'rgb(255 255 255 / 0.16)';
        for (let i = 0; i < 12; i += 1) {
          const turn = (i / 12) * Math.PI * 2 + (isStill ? 0 : now * 0.22);
          pen.beginPath();
          pen.moveTo(middle[0], middle[1]);
          pen.arc(middle[0], middle[1], reach, turn, turn + Math.PI / 12);
          pen.fill();
        }
        pen.fillStyle = WHITE;
        for (const { turn, far, size: dot } of isStill ? [] : crumbs) {
          const out = size * (0.4 + far * 1.5 * (1 - Math.exp(-age * 2.4)));
          pen.globalAlpha = Math.max(0, 1 - age * 0.42);
          pen.beginPath();
          pen.arc(middle[0] + Math.cos(turn) * out, middle[1] + Math.sin(turn) * out + age * age * 90, dot, 0, Math.PI * 2);
          pen.fill();
        }
        pen.globalAlpha = 1;
        drawOne(plates.get(left.id), middle[0], middle[1], size, isStill ? 0 : Math.sin(now * 1.6) * 0.06);
        return;
      }

      // Each side has its colour, and the winner's side takes the whole screen.
      const take = over * over * (3 - 2 * over);
      const edge = current ? (current.winner === 0 ? 0.5 + take * 0.62 : 0.5 - take * 0.62) : 0.5;
      const wave = (isStill ? 0 : 1) * (0.012 + (current ? (1 - over) * 0.05 : 0));
      pen.fillStyle = WHITE;
      pen.fillRect(0, 0, width, height);
      pen.fillStyle = ORANGE;
      pen.beginPath();
      pen.moveTo(0, 0);
      for (let i = 0; i <= 24; i += 1) {
        const along = i / 24;
        const at = edge + Math.sin(along * 9 + now * 3) * wave + (0.5 - along) * 0.1;
        if (isTall) pen.lineTo(along * width, at * height);
        else pen.lineTo(at * width, along * height);
      }
      if (isTall) pen.lineTo(width, 0);
      else pen.lineTo(0, height);
      pen.fill();

      const enter = isStill ? 1 : 1 - Math.exp(-age * 6) * Math.cos(age * 13);
      [left, right].forEach((memory, side) => {
        const away = side === 0 ? -1 : 1;
        const spot = isTall ? [width / 2, height * (side === 0 ? 0.265 : 0.69)] : [width * (0.5 + away * 0.235), height * 0.5];
        const size = isTall ? Math.min(width * 0.52, height * 0.27) : Math.min(width * 0.3, height * 0.52);
        const off = (1 - enter) * away * (isTall ? height : width) * 0.5;
        const [x, y] = isTall ? [spot[0], spot[1] + off] : [spot[0] + off, spot[1]];
        const picture = plates.get(memory.id);
        if (!current) drawOne(picture, x, y, size, isStill ? 0 : Math.sin(now * 2 + side * 2) * 0.07);
        else if (current.winner === side) {
          // It lunges at the other one.
          const lunge = Math.sin(Math.min(1, over * 3) * Math.PI) * size * 0.75;
          drawOne(picture, x - (isTall ? 0 : away * lunge), y - (isTall ? away * lunge : 0), size * (1 + take * 0.12), over * away * -0.5);
        } else if (over < 0.14) drawOne(picture, x, y, size, 0);
        else if (picture && !isStill) drawSmashed(pen, picture, current.pieces, x, y, size, (over - 0.14) * FIGHT_SECONDS);
      });
    }), stopFitting].reduce((first, second) => () => {
      first();
      second();
    });
  }, [start]);

  const pick = (winner: 0 | 1) => {
    if (isFighting || line.length < 2) return;
    fight.current = { winner, at: performance.now() / 1000, pieces: smash() };
    setIsFighting(true);
    setTimeout(Sound.smash, 140);
  };

  useEffect(() => {
    if (!isFighting) return;
    const timer = setTimeout(() => {
      const { winner } = fight.current!;
      fight.current = null;
      const next = [...line.slice(2), line[winner]];
      if (next.length === 1) Sound.cheer();
      setLine(next);
      setIsFighting(false);
    }, FIGHT_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [isFighting, line]);

  const again = () => setLine(shuffled(start));
  const fights = start.length - 1;

  return (
    <PlayScreen label="Dish battle" onClose={onClose}>
      <canvas ref={canvas} aria-hidden="true" />
      {champion ? (
        <>
          <div className="battle-top" role="status"><p>The one you would have again</p><h1>{headingFor(champion).title}</h1></div>
          <div className="battle-end">
            <button onClick={() => onOrder(champion)} className="line-action is-inline">{champion.category === 'Dineout' ? 'Book again' : 'Order again'}</button>
            <button onClick={again} className="link">Another battle</button>
          </div>
        </>
      ) : (
        <>
          <div className="battle-sides">
            {([0, 1] as const).map(side => (
              <button key={line[side].id} onClick={() => pick(side)} disabled={isFighting}>
                <b>{headingFor(line[side]).title}</b>
              </button>
            ))}
          </div>
          <p className="battle-count">Tap the one you'd have again. {fights - line.length + 2} of {fights}</p>
        </>
      )}
    </PlayScreen>
  );
};
