import type { OrderMemory } from '../types/memory';

const isDay = (date: string) => /^\d{4}-\d\d-\d\d$/.test(date);
const pad = (value: number) => String(value).padStart(2, '0');

/** Every month from the first meal to the last, as "2026-12", oldest first. */
export function monthsOf(memories: OrderMemory[]): string[] {
  const found = memories.filter(memory => isDay(memory.date)).map(memory => memory.date.slice(0, 7)).sort();
  if (!found.length) return [];
  const months: string[] = [];
  let [year, month] = found[0].split('-').map(Number);
  const last = found[found.length - 1];
  for (;;) {
    const key = `${year}-${pad(month)}`;
    months.push(key);
    if (key >= last) return months;
    month += 1;
    if (month > 12) [year, month] = [year + 1, 1];
  }
}

/** How many days a month has, and which column its first day goes in when weeks start on Monday. */
export function shapeOf(month: string): { days: number; startsAt: number } {
  const [year, number] = month.split('-').map(Number);
  return { days: new Date(year, number, 0).getDate(), startsAt: (new Date(year, number - 1, 1).getDay() + 6) % 7 };
}

export const dayIn = (month: string, day: number) => `${month}-${pad(day)}`;

export const monthName = (month: string, isShort = false) =>
  new Date(`${month}-01T12:00:00`).toLocaleDateString('en-IN', isShort ? { month: 'short' } : { month: 'long', year: 'numeric' });
