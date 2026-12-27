import type { OrderMemory } from '../types/memory';
import { monthYear } from './dates';

const LONGEST = 48;
/** Two names that share a brand can run longer, because the brand is written once. */
const LONGEST_SHARED = 80;

/** "Moxie Beauty Leave in Conditioner" after "Moxie Beauty Curl Cream" becomes "Leave in Conditioner". */
function withoutShared(first: string, second: string): string {
  const [before, words] = [first.toLowerCase().split(' '), second.split(' ')];
  const shared = words.findIndex((word, i) => word.toLowerCase() !== before[i]);
  return shared >= 2 ? words.slice(shared).join(' ') : second;
}

/** "Jamoon and Rava Onion Masala", or "Jamoon and 3 more" when there are too many to name. */
export const titleFor = (items: { name: string; isExtra?: boolean }[], nameBoth = false) => {
  const [first, second, ...others] = items.filter(item => !item.isExtra).map(item => item.name);
  if (!second) return first ?? '';
  if (others.length) return `${first} and ${others.length + 1} more`;
  if (first.length + second.length <= LONGEST) return `${first} and ${second}`;
  const rest = withoutShared(first, second);
  return nameBoth || (rest !== second && first.length + rest.length <= LONGEST_SHARED) ? `${first} and ${rest}` : `${first} and 1 more`;
};

/** The words shown with a dish: what it was for if the person said so, or else what it was. */
export function headingFor(memory: OrderMemory): { title: string; line: string } {
  const dish = titleFor(memory.items) || memory.title;
  return memory.festivalOrEvent
    ? { title: memory.festivalOrEvent, line: `${memory.category === 'Dineout' ? memory.restaurantOrStore : dish}, ${monthYear(memory.date)}` }
    : { title: dish, line: `${memory.restaurantOrStore}, ${monthYear(memory.date)}` };
}
