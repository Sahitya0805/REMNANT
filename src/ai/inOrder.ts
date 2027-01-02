import type { OrderMemory } from '../types/memory';
import type { Basket, BasketLine } from '../types/relive';
import type { StageItem } from '../stage/dishStage';
import { dishFor } from '../stage/dishFor';
import { titleFor } from '../utils/heading';
import { photosOf } from '../utils/photo';

const plain = (name: string) => name.trim().toLowerCase();

/** What was had last time that this line covers. One line can cover two things Swiggy now sells as one. */
const coveredBy = (line: BasketLine, names: string[]) => names.filter(name => line.wanted === name || line.wanted.split(', ').includes(name));

/** A different dish from the one remembered, and not only another size of it. */
export const isSwap = (line: BasketLine) => !line.same && ![line.wanted, ...line.wanted.split(', ')].some(name => plain(name) === plain(line.name));

export interface InOrder {
  /** What is really being ordered, when that isn't what the memory has. */
  title?: string;
  swaps: BasketLine[];
  /** At least one thing in the order is from the memory. */
  hasOriginal: boolean;
  shown: StageItem | null;
}

/** Compares what is being ordered with the memory, so the page never names or shows something else. */
export function inOrder(memory: OrderMemory, baskets: Basket[], quantities: number[][]): InOrder {
  const lines = baskets.flatMap((basket, b) => basket.lines.filter((_, l) => (quantities[b]?.[l] ?? 0) > 0));
  const remembered = memory.items.filter(item => !item.isExtra).map(item => item.name);
  const swaps = lines.filter(isSwap);
  const covered = new Set(lines.filter(line => !isSwap(line) && !line.isPicked).flatMap(line => coveredBy(line, remembered)));
  const isAsRemembered = lines.length === 0 || (swaps.length === 0 && !lines.some(line => line.isPicked) && remembered.every(name => covered.has(name)));
  const hasOriginal = lines.some(line => !isSwap(line) && !line.isPicked);

  const own = photosOf(memory);
  if (isAsRemembered && (own.photo || !lines.some(line => line.image))) return { swaps, hasOriginal, shown: null };

  // The memory's own pictures are kept for the dishes that are still from it.
  const images = lines.flatMap(line => line.image ?? (isSwap(line) || line.isPicked ? undefined : memory.items.find(item => item.image && coveredBy(line, [item.name]).length)?.image) ?? []);
  const [photo, side] = new Set(images);
  // Without a photo of it the circle stays empty, because a picture of some other dish would be wrong.
  const dish = dishFor(isAsRemembered ? memory : { ...memory, title: '', items: lines.map(({ name, quantity }) => ({ name, quantity, price: 0 })) });
  return { title: isAsRemembered ? undefined : titleFor(lines), swaps, hasOriginal, shown: { dish, photo, side, isWaiting: !photo } };
}
