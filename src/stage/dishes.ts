import type { DishName } from './dishFor';

/** What the drawing does to a dish: flicker its candles, give off steam, swirl its milk, or nothing. */
export const Effect = { candles: 0, steam: 1, swirl: 2, none: 3 } as const;

/** Where the dish stands in its picture: its lowest edge, its highest edge, how far below that steam starts, and how wide its shadow is. */
type Stand = [floor: number, top: number, steam: number, shadow: number];

/** Cells of ingredients.webp, counted from the top left. */
const Piece = {
  strawberry: 0, chocolate: 1, truffle: 2, chocolateChip: 3,
  chilli: 4, bayLeaf: 5, sprig: 6, smallChilli: 7,
  egg: 8, rose: 9, laddoo: 10, almond: 11,
  bean: 12, darkBean: 13, lightBean: 14, mint: 15,
} as const;

/** x and y from the middle, size, turn, nearness, blur. In screen heights on a wide screen, and screen widths on a tall one. */
export type Spot = [x: number, y: number, size: number, turn: number, near: number, blur: number];
type Spots = { wide: Spot[]; tall: Spot[] };

const BESIDE_CAKE: Spots = {
  wide: [[-0.53, -0.17, 0.17, -0.35, 1.25, 0], [0.5, 0.03, 0.15, 0.5, 1.1, 0.6], [0.43, -0.33, 0.085, 0, 0.8, 1.6], [-0.4, 0.2, 0.06, 1.9, 0.7, 2]],
  tall: [[-0.33, -0.5, 0.2, -0.35, 1.25, 0], [0.35, 0.5, 0.17, 0.5, 1.1, 0.5], [0.36, -0.56, 0.11, 0, 0.8, 1.4], [-0.38, 0.47, 0.08, 1.9, 0.7, 1.8]],
};
const BESIDE_PLATE: Spots = {
  wide: [[0.52, -0.17, 0.21, -0.7, 1.25, 0], [-0.54, -0.08, 0.2, -0.6, 1.1, 0.4], [-0.36, -0.34, 0.1, 0.4, 0.8, 1.4], [0.42, 0.21, 0.085, 2.2, 0.7, 2]],
  tall: [[0.32, -0.52, 0.27, -0.7, 1.25, 0], [-0.36, -0.48, 0.24, -0.6, 1.1, 0.3], [0.38, 0.42, 0.13, 0.4, 0.8, 1.2], [-0.34, 0.46, 0.1, 2.2, 0.7, 1.8]],
};
const BESIDE_BOWL: Spots = {
  wide: [[-0.57, -0.13, 0.16, -0.3, 1.25, 0], [0.57, -0.2, 0.14, 0.3, 1.1, 0.3], [0.5, 0.17, 0.11, 1.2, 0.8, 1.2], [-0.42, 0.22, 0.06, 2.6, 0.7, 2]],
  tall: [[-0.32, -0.52, 0.19, -0.3, 1.25, 0], [0.34, -0.5, 0.18, 0.3, 1.1, 0.2], [0.34, 0.48, 0.13, 1.2, 0.8, 1.2], [-0.36, 0.44, 0.08, 2.6, 0.7, 1.8]],
};
const BESIDE_SWEETS: Spots = {
  wide: [[0.5, -0.16, 0.24, -0.5, 1.25, 0], [-0.5, -0.18, 0.12, 0.6, 1.1, 0.3], [-0.42, 0.17, 0.075, 2.3, 0.8, 1.5], [0.45, 0.2, 0.07, 0.3, 0.7, 2.2]],
  tall: [[0.26, -0.48, 0.31, -0.5, 1.25, 0], [-0.34, -0.44, 0.15, 0.6, 1.1, 0.2], [-0.3, 0.42, 0.1, 2.3, 0.8, 1.4], [0.36, 0.46, 0.09, 0.3, 0.7, 2]],
};
const BESIDE_GLASS: Spots = {
  wide: [[-0.45, -0.2, 0.12, 0.3, 1.25, 0], [0.45, -0.02, 0.13, 0.2, 1.1, 0.3], [0.35, -0.33, 0.075, -0.4, 0.8, 1.5], [-0.42, 0.18, 0.09, 0.5, 0.8, 1.2]],
  tall: [[-0.36, -0.42, 0.15, 0.3, 1.25, 0], [0.37, -0.08, 0.16, 0.2, 1.1, 0.2], [0.33, -0.56, 0.09, -0.4, 0.8, 1.4], [-0.36, 0.4, 0.11, 0.5, 0.8, 1.2]],
};

export interface Dish {
  effect: number;
  wide: Stand;
  tall: Stand;
  pieces: number[];
  spots: Spots;
}

export const DISHES: Record<DishName, Dish> = {
  cake: { effect: Effect.candles, wide: [0.7589, 0.1866, 0, 1], tall: [0.6315, 0.2872, 0, 1], pieces: [Piece.strawberry, Piece.chocolate, Piece.truffle, Piece.chocolate], spots: BESIDE_CAKE },
  biryani: { effect: Effect.steam, wide: [0.7349, 0.2106, 0.1, 1], tall: [0.6033, 0.3154, 0.075, 1], pieces: [Piece.chilli, Piece.bayLeaf, Piece.mint, Piece.bayLeaf], spots: BESIDE_PLATE },
  ramen: { effect: Effect.steam, wide: [0.7366, 0.2089, 0.07, 1], tall: [0.6016, 0.3171, 0.05, 1], pieces: [Piece.egg, Piece.smallChilli, Piece.mint, Piece.smallChilli], spots: BESIDE_BOWL },
  sweets: { effect: Effect.none, wide: [0.603, 0.2308, 0, 1], tall: [0.534, 0.3222, 0, 1], pieces: [Piece.rose, Piece.almond, Piece.almond, Piece.laddoo], spots: BESIDE_SWEETS },
  coffee: { effect: Effect.swirl, wide: [0.7742, 0.1712, 0, 0.56], tall: [0.7099, 0.2088, 0, 0.56], pieces: [Piece.bean, Piece.darkBean, Piece.lightBean, Piece.chocolateChip], spots: BESIDE_GLASS },
  dosa: { effect: Effect.none, wide: [0.7228, 0.2226, 0, 1], tall: [0.5987, 0.3201, 0, 1], pieces: [Piece.smallChilli, Piece.mint, Piece.mint, Piece.smallChilli], spots: BESIDE_BOWL },
  pizza: { effect: Effect.none, wide: [0.7245, 0.2209, 0, 1], tall: [0.6065, 0.3122, 0, 1], pieces: [Piece.mint, Piece.smallChilli, Piece.mint, Piece.chilli], spots: BESIDE_BOWL },
  burger: { effect: Effect.none, wide: [0.6813, 0.2642, 0, 0.8], tall: [0.5888, 0.3299, 0, 0.9], pieces: [Piece.smallChilli, Piece.mint, Piece.mint, Piece.smallChilli], spots: BESIDE_CAKE },
  taco: { effect: Effect.none, wide: [0.7392, 0.1962, 0, 0.6], tall: [0.6654, 0.2434, 0, 0.75], pieces: [Piece.mint, Piece.smallChilli, Piece.mint, Piece.chilli], spots: BESIDE_GLASS },
  smoothie: { effect: Effect.none, wide: [0.7855, 0.16, 0, 0.56], tall: [0.7406, 0.1781, 0, 0.56], pieces: [Piece.strawberry, Piece.strawberry, Piece.mint, Piece.mint], spots: BESIDE_GLASS },
  groceries: { effect: Effect.none, wide: [0.7755, 0.16, 0, 1], tall: [0.6345, 0.2742, 0, 1], pieces: [Piece.strawberry, Piece.almond, Piece.mint, Piece.almond], spots: BESIDE_CAKE },
  thali: { effect: Effect.none, wide: [0.7009, 0.2446, 0, 1], tall: [0.5853, 0.3335, 0, 1], pieces: [Piece.chilli, Piece.bayLeaf, Piece.mint, Piece.bayLeaf], spots: BESIDE_PLATE },
};

/** The person's own photo, shown inside the circle instead of a dish. It has no shadow. */
export const PHOTO_STAND: Stand = [0.75, 0.2, 0, 0];

/** Where the second dish sits, compared to the size of the first one's circle. */
export const SIDE = { x: 0.66, y: 0.72, radius: 0.4 };

/** The small cut-out used in lists. */
export const dishPicture = (dish: DishName) => `/dishes/${dish}.webp`;
