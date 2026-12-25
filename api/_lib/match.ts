import type { BasketLine, PastChoice, WantedItem } from '../../src/types/relive.js';
import { photoUrl } from './items.js';

const FILLER = new Set(['with', 'and', 'the', 'of', 'in', 'a', 'pack', 'set', 'fresh']);
const SIZE = /^\d+(\.\d+)?(g|gm|gms|kg|ml|l|ltr|pc|pcs)$/;
const NON_VEG = new Set(['chicken', 'mutton', 'egg', 'fish', 'prawn', 'beef', 'pork', 'lamb', 'keema', 'meat', 'bacon', 'ham', 'crab', 'seafood', 'turkey', 'pepperoni']);

const singular = (word: string) => (word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word);
const words = (name: string) =>
  (name.toLowerCase().match(/[\p{L}\p{N}.]+/gu) ?? []).filter(word => !FILLER.has(word) && !SIZE.test(word)).map(singular);

const hasMeat = (name: string) => words(name).some(word => NON_VEG.has(word));

/** "Chicken Biryani" becomes "Biryani", to look for its veg version. */
export const withoutMeat = (name: string) => name.split(/\s+/).filter(word => !hasMeat(word)).join(' ') || name;

/** How well a live item stands in for a past one: 1 when every word is there, 0 when it shouldn't be offered. */
export function likeness(wanted: string, found: string): number {
  const wantedWords = [...new Set(words(wanted))];
  const foundWords = new Set(words(found));
  // Never stand in a meat dish for one that didn't mention that meat.
  if ([...foundWords].some(word => NON_VEG.has(word) && !wantedWords.includes(word))) return 0;
  if (!wantedWords.length) return 0;
  const score = wantedWords.filter(word => foundWords.has(word)).length / wantedWords.length;
  return score >= 0.6 ? score : 0;
}

/** The closest match by name. Among equals, the one with the fewest extra words, then Swiggy's own order. */
export function closest<T>(wanted: string, found: T[], nameOf: (item: T) => string): T | undefined {
  return found
    .map((item, index) => ({ item, index, score: likeness(wanted, nameOf(item)), extra: words(nameOf(item)).length }))
    .filter(candidate => candidate.score > 0)
    .sort((a, b) => b.score - a.score || a.extra - b.extra || a.index - b.index)[0]?.item;
}

export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Swiggy sends stock as true/false, 1/0 or "1"/"0", and leaves it out when there's nothing to say. */
export const isInStock = (value: unknown) => value === undefined || value === null || value === true || Number(value) > 0;

interface Picked {
  cart: { variants?: Pick[]; variantsV2?: Pick[]; addons?: { group_id: string; choice_id: string }[] };
  options: string[];
  price?: number;
  sameAsBefore: boolean;
}
interface Pick { group_id: string; variation_id: string }

/** Picks last time's size and extras where they still exist, and Swiggy's defaults where a choice is required. */
export function pickOptions(item: Record<string, any>, past?: PastChoice, vegOnly = false): Picked | null {
  const allowed = (choice: Record<string, any>) =>
    isInStock(choice.inStock) && !(vegOnly && (hasMeat(String(choice.name ?? '')) || (choice.isVeg !== undefined && !Number(choice.isVeg))));
  const isV2 = Boolean(item.variantsV2?.length);
  const groups = new Map<string, Record<string, any>[]>();
  if (isV2) {
    for (const group of item.variantsV2) groups.set(String(group.groupId), group.variations ?? []);
  } else {
    for (const variation of item.variations ?? []) {
      const groupId = String(variation.groupId ?? '');
      groups.set(groupId, [...groups.get(groupId) ?? [], variation]);
    }
  }

  const options: string[] = [];
  const chosen = new Map<string, Record<string, any>>();
  let sameAsBefore = true;

  for (const [groupId, variations] of groups) {
    const usable = variations.filter(variation => {
      const pair = variation.dependsOn && chosen.get(String(variation.dependsOn.groupId));
      return allowed(variation) && (!pair || String(pair.id) === String(variation.dependsOn.variationId));
    });
    const before = past?.variants?.find(variant => variant.groupId === groupId);
    const previous = before && usable.find(variation => String(variation.id) === before.id);
    const variation = previous ?? usable.find(option => Number(option.default) === 1) ?? usable[0];
    if (!variation) return null;
    if (!previous) sameAsBefore = false;
    chosen.set(groupId, variation);
    if (variation.name) options.push(String(variation.name));
  }
  // A choice can depend on a group that is listed after it.
  for (const variation of chosen.values()) {
    const pair = variation.dependsOn && chosen.get(String(variation.dependsOn.groupId));
    if (pair && String(pair.id) !== String(variation.dependsOn.variationId)) return null;
  }

  const addons: { group_id: string; choice_id: string }[] = [];
  let addonPrice = 0;
  let addonsFound = 0;
  for (const group of item.addons ?? []) {
    const choices = (group.choices ?? []).filter(allowed) as Record<string, any>[];
    const most = Number(group.maxAddons) > 0 ? Number(group.maxAddons) : Infinity;
    const wanted = (past?.addons ?? []).filter(addon => addon.groupId === String(group.groupId)).map(addon => addon.id);
    const picks = choices.filter(choice => wanted.includes(String(choice.id))).slice(0, most);
    addonsFound += picks.length;
    const least = Number(group.minAddons) || 0;
    if (picks.length < least) {
      sameAsBefore = false;
      const spare = choices.filter(choice => !picks.includes(choice)).sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
      picks.push(...spare.slice(0, least - picks.length));
      if (picks.length < least) return null;
    }
    for (const pick of picks) {
      addons.push({ group_id: String(group.groupId), choice_id: String(pick.id) });
      addonPrice += Number(pick.price) || 0;
      if (pick.name) options.push(String(pick.name));
    }
  }
  if (addonsFound < (past?.addons?.length ?? 0)) sameAsBefore = false;

  const picks = [...chosen].map(([groupId, variation]) => ({ group_id: groupId, variation_id: String(variation.id) }));
  const variantPrices = [...chosen.values()].map(variation => Number(variation.price) || 0);
  const base = Number(item.price) || 0;
  const itemPrice = item.priceModel === 'combination'
    ? Math.max(0, ...variantPrices) || base
    : base + variantPrices.reduce((sum, price) => sum + price, 0);

  return {
    cart: {
      ...(picks.length ? { [isV2 ? 'variantsV2' : 'variants']: picks } : {}),
      ...(addons.length ? { addons } : {}),
    },
    options,
    price: itemPrice ? itemPrice + addonPrice : undefined,
    sameAsBefore,
  };
}

/** Turns search_menu rows into a basket line, or null if nothing in stock is close enough. */
export function toFoodLine(wanted: WantedItem, rows: Record<string, any>[], vegOnly = false): BasketLine | null {
  // Veg only means marked veg by the restaurant, not just missing a mark.
  const available = rows.filter(row => row.menu_item_id !== undefined && isInStock(row.inStock) && (!vegOnly || Number(row.isVeg) > 0));
  const exact = available.find(row => String(row.menu_item_id) === wanted.choice?.itemId);
  const item = exact ?? closest(vegOnly ? withoutMeat(wanted.name) : wanted.name, available, row => String(row.name));
  const picked = item && pickOptions(item, wanted.choice, vegOnly);
  if (!item || !picked) return null;
  return {
    wanted: wanted.name,
    name: String(item.name),
    quantity: wanted.quantity,
    price: picked.price,
    isVeg: item.isVeg === undefined ? undefined : Number(item.isVeg) > 0,
    image: photoUrl(item.imageUrl) ?? undefined,
    options: picked.options,
    same: Boolean(exact || sameName(wanted.name, item.name)) && picked.sameAsBefore,
    cart: { menu_item_id: String(item.menu_item_id), quantity: wanted.quantity, ...picked.cart },
  };
}

const vegMark = (classifier: unknown) =>
  /non/i.test(String(classifier ?? '')) ? false : /^veg/i.test(String(classifier ?? '')) ? true : undefined;

/** Turns search_products results into a basket line, or null if nothing in stock is close enough. */
export function toInstamartLine(wanted: WantedItem, products: Record<string, any>[], vegOnly = false): BasketLine | null {
  const variations = products.flatMap(product =>
    (product.variations ?? [])
      .filter((variation: any) => variation.spinId && variation.skuId && isInStock(variation.isInStockAndAvailable)
        && !(vegOnly && vegMark(variation.vegClassifier) === false))
      .map((variation: any) => ({ ...variation, name: String(variation.displayName || product.displayName) }))
  ) as Record<string, any>[];
  const best = closest(vegOnly ? withoutMeat(wanted.name) : wanted.name, variations, variation => variation.name);
  if (!best) return null;
  const size = wanted.name.toLowerCase().replace(/\s+(?=(g|gm|kg|ml|l)\b)/g, '').match(/\d+(\.\d+)?(g|gm|kg|ml|l)\b/)?.[0];
  const sameSize = size && variations.find(variation =>
    variation.name === best.name && String(variation.quantityDescription ?? '').toLowerCase().replace(/\s/g, '').includes(size));
  const item = sameSize || best;
  const most = Number(item.maxQuantity) || Infinity;
  const quantity = Math.min(wanted.quantity, most);
  return {
    wanted: wanted.name,
    name: item.name,
    quantity,
    maxQuantity: Number(item.maxQuantity) || undefined,
    isVeg: vegMark(item.vegClassifier),
    price: Number(item.price?.offerPrice) || Number(item.price?.mrp) || undefined,
    image: photoUrl(item.imageUrl) ?? undefined,
    options: item.quantityDescription ? [String(item.quantityDescription)] : [],
    same: sameName(wanted.name, item.name) && quantity === wanted.quantity,
    cart: { spinId: String(item.spinId), skuId: String(item.skuId), quantity },
  };
}
