import React, { useEffect, useRef } from 'react';
import { createDishStage, type DishStage, type StageItem } from '../../stage/dishStage';

/** The moving dishes, run by a game instead of by swiping. `onReady` gets nothing where WebGL is off. */
export const PlayStage: React.FC<{ onReady: (stage: DishStage | null) => void; items: StageItem[]; index: number }> = ({ onReady, items, index }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<DishStage | null>(null);
  const latest = useRef({ onReady, items, index });

  useEffect(() => {
    latest.current = { onReady, items, index };
    stage.current?.show(items, index);
  });

  useEffect(() => {
    try {
      stage.current = createDishStage(canvas.current!, {
        isStill: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        onGo: () => undefined,
        onDrift: () => undefined,
      });
      stage.current.show(latest.current.items, latest.current.index);
    } catch (error) {
      console.warn('The moving dishes are off:', error);
    }
    latest.current.onReady(stage.current);
    return () => {
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);

  return <canvas ref={canvas} aria-hidden="true" />;
};
