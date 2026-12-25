import type { OrderMemory } from '../types/memory';
import { monthYear } from './dates';

/** "Jamoon and Rava Onion Masala", or "Jamoon and 3 more" when there are too many to name. */
export const titleFor = (items: { name: string }[]) => {
  const [first, second, ...others] = items.map(item => item.name);
  if (!second) return first ?? '';
  return others.length || first.length + second.length > 48 ? `${first} and ${others.length + 1} more` : `${first} and ${second}`;
};

/** The words shown with a dish: what it was for if the person said so, or else what it was. */
export function headingFor(memory: OrderMemory): { title: string; line: string } {
  const dish = titleFor(memory.items) || memory.title;
  return memory.festivalOrEvent
    ? { title: memory.festivalOrEvent, line: `${memory.category === 'Dineout' ? memory.restaurantOrStore : dish}, ${monthYear(memory.date)}` }
    : { title: dish, line: `${memory.restaurantOrStore}, ${monthYear(memory.date)}` };
}
