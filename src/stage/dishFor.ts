import type { OrderMemory } from '../types/memory';

export type DishName =
  | 'cake' | 'ramen' | 'coffee' | 'sweets' | 'biryani' | 'dosa' | 'pizza' | 'burger' | 'taco' | 'smoothie' | 'groceries' | 'thali';

/** Checked in order against each item's name, so "chocolate cake" is a cake and "coffee cake" is too. */
const WORDS: [DishName, RegExp][] = [
  ['cake', /cake|pastr(y|ies)|brownie|cupcake|muffin|gateau|cheesecake/i],
  ['pizza', /pizza|calzone/i],
  ['burger', /burger|slider|sandwich|vada pav|pav bhaji|zinger/i],
  ['taco', /taco|burrito|quesadilla|nacho|\broll\b|wrap|shawarma|kathi|frankie/i],
  ['ramen', /ramen|noodle|chow ?mein|pho\b|hakka|maggi|pasta|spaghetti|udon|laksa|thukpa|soup/i],
  ['biryani', /biryani|biriyani|pulao|fried rice|\brice\b|khichdi/i],
  ['dosa', /dosa|\brava\b|uttapam|idli|vada|appam/i],
  ['sweets', /ladd?oo?|ladd?u|jamu?n\b|jamoo?n\b|barfi|burfi|katli|jalebi|rasgulla|rasmalai|halwa|mithai|sweet box|peda\b/i],
  ['coffee', /coffee|latte|cappuccino|espresso|mocha|americano|\btea\b|chai|cold brew|croissant/i],
  ['smoothie', /smoothie|shake|juice|lassi|falooda|boba|frappe|cola|coke|pepsi|sprite|soda|mojito|lemonade/i],
];

/** The dish to draw for an order: the first item that names one, then the kind of order. */
export function dishFor(memory: OrderMemory): DishName {
  for (const text of [...memory.items.map(item => item.name), memory.title]) {
    const match = WORDS.find(([, words]) => words.test(text));
    // A grocery order is a full basket, unless it is a single thing.
    if (match && !(memory.category === 'Instamart' && memory.items.length > 1 && match[0] !== 'sweets' && match[0] !== 'cake')) return match[0];
  }
  return memory.category === 'Instamart' ? 'groceries' : 'thali';
}
