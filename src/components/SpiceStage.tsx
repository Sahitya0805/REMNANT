import React, { useEffect, useRef } from 'react';
import type { DishName } from '../scene/dishFor';
import type { SpiceScene } from '../scene/spiceScene';

/** What shares the screen with the dish. "behind" means it is covered, so it stops moving. */
export type StageLayout = 'home' | 'order' | 'login' | 'behind';

function placeFor(layout: StageLayout) {
  const isSmall = window.innerWidth <= 760;
  if (layout === 'login') return isSmall ? { x: 0, y: 0.5, distance: 13.8 } : { x: 0.4, y: -0.03, distance: 9 };
  if (layout === 'order') return isSmall ? { x: 0, y: 0.73, distance: 17 } : { x: -0.38, y: 0, distance: 9.4 };
  return isSmall ? { x: 0, y: 0.35, distance: 16.4 } : { x: 0.4, y: -0.03, distance: 9.2 };
}

/** The moving background: spice grains that gather into a dish. Without WebGL only the colour behind it shows. */
export const SpiceStage: React.FC<{ dish: DishName; layout: StageLayout }> = ({ dish, layout }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<SpiceScene | null>(null);
  const latest = useRef({ dish, layout });

  const apply = () => {
    const { dish: name, layout: shape } = latest.current;
    scene.current?.place(placeFor(shape));
    scene.current?.show(name);
    scene.current?.sleep(shape === 'behind');
  };

  useEffect(() => {
    let isGone = false;
    // Loaded separately, so the page is usable before the 3D code arrives.
    import('../scene/spiceScene')
      .then(({ createSpiceScene }) => {
        if (isGone || !canvas.current) return;
        scene.current = createSpiceScene(canvas.current, window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        apply();
      })
      .catch(error => console.warn('The moving background is off:', error));
    window.addEventListener('resize', apply);
    return () => {
      isGone = true;
      window.removeEventListener('resize', apply);
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    latest.current = { dish, layout };
    apply();
  }, [dish, layout]);

  return (
    <div aria-hidden="true" className={`stage stage-${layout}`}>
      <canvas ref={canvas} />
      <div className="stage-shade" />
    </div>
  );
};
