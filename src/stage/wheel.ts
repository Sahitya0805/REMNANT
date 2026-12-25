import type { DishName } from './dishFor';
import type { Sprite } from './pieces';

/** The order of the dishes in all.webp, four in a row. */
const SHEET: DishName[] = ['cake', 'ramen', 'coffee', 'sweets', 'biryani', 'dosa', 'pizza', 'burger', 'taco', 'smoothie', 'groceries', 'thali'];
export const DISH_ROWS = 3;
/** Photos of real orders go in the rows under the dishes. */
export const PHOTO_CELLS = 12;
export const SHEET_ROWS = DISH_ROWS + PHOTO_CELLS / 4;

export const cellFor = (dish: DishName) => SHEET.indexOf(dish);

const SPIN_SECONDS = 2.5;
const LAND_SECONDS = 0.55;
const TURNS = 3;

const ease = (x: number) => 1 - (1 - x) ** 3.4;
const smooth = (x: number) => x * x * (3 - 2 * x);
const clamp = (x: number) => Math.min(1, Math.max(0, x));

/** The dishes circle round and slow down, and the last one at the front is the pick. */
export function createWheel(all: number[], winner: number, leaving: number, onTick: () => void) {
  const others = [...new Set(all)].filter(cell => cell !== winner);
  // A wheel with too few places looks empty, so it borrows from the other dishes.
  for (const cell of SHEET.keys()) if (others.length < 7 && cell !== winner && !others.includes(cell)) others.push(cell);
  const cells = [winner, ...others.slice(0, 8)];
  const gap = (Math.PI * 2) / cells.length;
  let time = 0;
  let lastPassed = 0;

  return {
    step(seconds: number) {
      time += seconds;
      const passed = Math.floor((ease(clamp(time / SPIN_SECONDS)) * TURNS * Math.PI * 2) / gap);
      if (passed !== lastPassed) onTick();
      lastPassed = passed;
    },
    /** 1 while the wheel has the screen, falling to 0 as the picked dish takes its place. */
    cover: () => 1 - smooth(clamp((time - SPIN_SECONDS) / LAND_SECONDS)),
    isDone: () => time > SPIN_SECONDS + LAND_SECONDS,
    sprites(width: number, height: number, isTall: boolean): Sprite[] {
      const unit = isTall ? width : height;
      const landing = smooth(clamp((time - SPIN_SECONDS) / LAND_SECONDS));
      const opening = ease(clamp(time / 0.6));
      const turned = (1 - ease(clamp(time / SPIN_SECONDS))) * TURNS * Math.PI * 2;
      const [wide, deep] = isTall ? [0.62, 0.2] : [0.72, 0.17];
      // The dish that was here shrinks into the middle of the wheel.
      const left = 1 - smooth(clamp(time / 0.35));
      const old: Sprite[] = left > 0
        ? [{ x: width / 2, y: height * (isTall ? 0.455 : 0.425), width: unit * 0.8 * left, height: unit * 0.8 * left, angle: (1 - left) * 2, alpha: left, cell: leaving }]
        : [];
      const circle = cells
        .map((cell, i) => {
          const angle = i * gap + turned;
          return { cell, i, near: Math.cos(angle), side: Math.sin(angle) };
        })
        .sort((a, b) => a.near - b.near)
        .map(({ cell, i, near, side }) => {
          const isWinner = i === 0;
          const away = isWinner ? 1 : 1 + landing * 1.6;
          const size = unit * (0.24 + 0.2 * (near + 1) + (isWinner ? landing * 0.16 : 0)) * opening;
          return {
            x: width / 2 + side * unit * wide * opening * away,
            y: height * (isTall ? 0.455 : 0.425) + near * unit * deep * opening * (isWinner ? 1 - landing : 1),
            width: size,
            height: size,
            angle: side * 0.18,
            alpha: isWinner ? 1 - smooth(clamp((landing - 0.55) / 0.45)) : 1 - landing,
            cell,
          };
        });
      return [...old, ...circle];
    },
  };
}
