import type { Basket, Remix } from '../types/relive';

const ASKS_ABOUT_THE_PAST = /^\s*(what|when|where|which|who|how|did|do|show|find|remember)\b/i;
// English, and the Hindi words people mix in: "mummy ke birthday wala cake mangao", "phir se".
const ASKS_TO_ORDER = /^\s*((please|can|could|would|let|i|we|you|us|want|like|to)\s+)*(re-?order|order|relive|repeat|recreate|get|bring|send)\b|\b(again|once more|mang(a|wa|va)o|bhejo|phir se|dobara)\b/i;

// "But veg" asks for a change. "Veg biryani" is just the name of a dish.
const VEG = /\b(but|make it|make them|only|all|in)\s+(pure\s+)?veg(etarian)?\b|(?<!non[\s-])\bveg(etarian)?\s+(only|version)\b/i;
const BUDGET = /\b(under|below|within|less than|max(imum)?|up\s?to)\s*(₹|rs\.?|inr)?\s*(\d{1,2},\d{3}|\d{2,5})\b(\s*(rupees|rs|bucks))?/i;
const MORE = /\b(double|twice|triple|thrice)\b(\s+(it|that|the order|the quantity))?/i;

const ASKS_FOR_TABLE = /\b(book|reserve)\b(\s+(me|us))?(\s+(a|the))?(\s+table)?(\s+(at|for))?|\btable\s+(at|for)\b/i;

export interface MemoryRequest {
  /** The words that describe the memory, without the changes asked for. */
  search: string;
  remix: Remix;
  wantsToOrder: boolean;
  /** "Book a table at Toit" goes back to the place instead of ordering from it. */
  wantsTable: boolean;
}

/** Splits "order Mom's birthday cake but veg, under ₹500" into the memory, the changes, and whether to order. */
export function readRequest(query: string): MemoryRequest {
  if (ASKS_ABOUT_THE_PAST.test(query)) return { search: query, remix: {}, wantsToOrder: false, wantsTable: false };
  if (ASKS_FOR_TABLE.test(query)) {
    return { search: query.replace(ASKS_FOR_TABLE, ' ').replace(/\s+/g, ' ').trim(), remix: {}, wantsToOrder: false, wantsTable: true };
  }
  const more = query.match(MORE)?.[1].toLowerCase();
  const maxPrice = Number(query.match(BUDGET)?.[4].replace(',', '')) || undefined;
  const remix: Remix = {
    ...(VEG.test(query) ? { vegOnly: true } : {}),
    ...(maxPrice ? { maxPrice } : {}),
    ...(more ? { times: /tri|thr/.test(more) ? 3 : 2 } : {}),
  };
  const search = query.replace(VEG, ' ').replace(BUDGET, ' ').replace(MORE, ' ').replace(/\s+/g, ' ').trim();
  return { search, remix, wantsToOrder: ASKS_TO_ORDER.test(query) || Object.keys(remix).length > 0, wantsTable: false };
}

export const describeRemix = ({ vegOnly, times, maxPrice }: Remix): string =>
  [vegOnly && 'veg only', times && `${times} times the quantity`, maxPrice && `under ₹${maxPrice}`].filter(Boolean).join(', ');

/**
 * The quantities to start with. With a budget, keeps items in order while they fit, and leaves the rest at 0.
 * Delivery and taxes aren't known yet, so the bill is checked against the budget again.
 */
export function startingQuantities(baskets: Basket[], maxPrice = Infinity): number[][] {
  let left = maxPrice;
  return baskets.map(basket => basket.lines.map(line => {
    const cost = (line.price ?? 0) * line.quantity;
    if (cost > left) return 0;
    left -= cost;
    return line.quantity;
  }));
}
