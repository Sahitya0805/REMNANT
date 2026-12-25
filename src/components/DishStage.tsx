import React, { useEffect, useRef, useState } from 'react';
import { createDishStage, type DishStage as Stage, type StageItem } from '../stage/dishStage';
import { dishPicture } from '../stage/dishes';

interface DishStageProps {
  items: StageItem[];
  index: number;
  /** "covered" means another screen is on top, so it stops moving. */
  mode: 'home' | 'login' | 'order' | 'sent' | 'covered';
  onGo: (index: number) => void;
}

/** The moving background: one dish at a time in front of its circle. Without WebGL it shows a plain picture instead. */
export const DishStage: React.FC<DishStageProps> = ({ items, index, mode, onGo }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const [isPlain, setIsPlain] = useState(false);
  const latest = useRef({ items, index, mode, onGo });

  const apply = () => {
    const { items: list, index: at, mode: now } = latest.current;
    if (!stage.current) return;
    if (list.length > 0) stage.current.show(list, at);
    stage.current.setOrder(now === 'order' || now === 'sent', now === 'sent');
    stage.current.setSwipe(now === 'home');
    stage.current.setAsleep(now === 'covered');
  };

  useEffect(() => {
    if (!canvas.current) return;
    try {
      stage.current = createDishStage(canvas.current, {
        isStill: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        onGo: next => latest.current.onGo(next),
        // The words fade while the dishes move.
        onDrift: distance => document.documentElement.style.setProperty('--settled', String(Math.max(0, 1 - distance * 2.6))),
      });
      apply();
    } catch (error) {
      console.warn('The moving background is off:', error);
      setIsPlain(true);
    }
    return () => {
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);

  useEffect(() => {
    latest.current = { items, index, mode, onGo };
    apply();
  });

  const current = items[index];
  return (
    <div aria-hidden="true" className={`stage stage-${mode}`}>
      {isPlain
        ? current && <img src={current.photo ?? dishPicture(current.dish)} alt="" className={current.photo ? 'stage-plain is-photo' : 'stage-plain'} />
        : <canvas ref={canvas} />}
    </div>
  );
};
