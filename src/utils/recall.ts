import type { OrderMemory } from '../types/memory';
import { orderDay } from '../ai/semanticSearch';

const DAY = 86_400_000;

const partOfDay = (time: string) => {
  const hour = Number(time.slice(0, 2));
  if (!/^\d{2}:/.test(time)) return '';
  return hour < 5 ? 'after midnight' : hour >= 21 ? 'night' : hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
};

/** "Tuesday night", as people remember a meal. Empty when the day isn't known. */
export function dayAndTime(memory: OrderMemory): string {
  const day = orderDay(memory);
  if (!day) return '';
  return [day.toLocaleDateString('en-IN', { weekday: 'long' }), partOfDay(memory.time)].filter(Boolean).join(' ');
}

/** "4 days ago", or "3 months ago". Empty when the day isn't known. */
export function howLongAgo(memory: OrderMemory, now = new Date()): string {
  const day = orderDay(memory);
  if (!day) return '';
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12).getTime() - day.getTime()) / DAY);
  if (days < 0) return '';
  if (days < 2) return days === 0 ? 'today' : 'yesterday';
  const [count, unit] = days < 45 ? [days, 'day'] : days < 365 ? [Math.round(days / 30.4), 'month'] : [Math.floor(days / 365), 'year'];
  return `${count} ${unit}${count === 1 ? '' : 's'} ago`;
}

const mainDish = (memory: OrderMemory) => memory.items.find(item => !item.isExtra)?.name.trim().toLowerCase();

/** How many of these orders had the same main dish from the same place, this one included. */
export const timesHad = (memories: OrderMemory[], memory: OrderMemory): number =>
  memories.filter(other => mainDish(other) && mainDish(other) === mainDish(memory) && other.restaurantOrStore === memory.restaurantOrStore).length;

export const timesInWords = (times: number) => (times === 2 ? 'twice' : `${times} times`);
