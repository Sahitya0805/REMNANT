import type { OrderMemory } from '../types/memory';
import { monthYear } from './dates';

/** The words shown with a dish: what it was for if the person said so, or else what it was. */
export function headingFor(memory: OrderMemory): { title: string; line: string } {
  const dish = memory.items[0]?.name ?? memory.title;
  return memory.festivalOrEvent
    ? { title: memory.festivalOrEvent, line: `${memory.category === 'Dineout' ? memory.restaurantOrStore : dish}, ${monthYear(memory.date)}` }
    : { title: dish, line: `${memory.restaurantOrStore}, ${monthYear(memory.date)}` };
}
