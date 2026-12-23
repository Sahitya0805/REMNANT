import type { OrderMemory } from '../types/memory';
import { orderDay } from '../ai/semanticSearch';

export interface Upcoming {
  memory: OrderMemory;
  date: Date;
  daysAway: number;
}

/** Occasions that fall on the same date every year. Diwali, Holi and Eid move, so they aren't here. */
const SAME_DATE_EVERY_YEAR = /birthday|bday|anniversary|christmas|new year|valentine|republic day|independence day/i;
const DAY = 86_400_000;

export const repeatsOnDate = (memory: OrderMemory) => SAME_DATE_EVERY_YEAR.test(memory.festivalOrEvent ?? '');

/** The next time this memory's date comes round, at noon so clock changes can't move the day. */
export function nextAnniversary(memory: OrderMemory, now = new Date()): Date | null {
  const day = orderDay(memory);
  if (!day) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const next = new Date(today.getFullYear(), day.getMonth(), day.getDate(), 12);
  if (next < today || next.getFullYear() <= day.getFullYear()) next.setFullYear(Math.max(today.getFullYear(), day.getFullYear()) + 1);
  // Someone's first year isn't over yet if the memory is newer than that.
  return next > day ? next : null;
}

/** The nearest occasion coming up that can be ordered again. */
export function nextOccasion(memories: OrderMemory[], withinDays = 45, now = new Date()): Upcoming | null {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  return memories
    .filter(memory => memory.festivalOrEvent && memory.category !== 'Dineout')
    .flatMap(memory => {
      const date = nextAnniversary(memory, now);
      return date ? [{ memory, date, daysAway: Math.round((date.getTime() - today.getTime()) / DAY) }] : [];
    })
    .filter(upcoming => upcoming.daysAway <= withinDays)
    .sort((a, b) => a.daysAway - b.daysAway)[0] ?? null;
}

const icsText = (value: string) => value.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
const icsDay = (date: Date) => `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;

/** A calendar event on the day, whose link opens this memory ready to order. Swiggy can't schedule orders itself. */
export function toCalendarEvent(memory: OrderMemory, origin: string, now = new Date()): string | null {
  const date = nextAnniversary(memory, now);
  if (!date) return null;
  const link = `${origin}/?relive=${encodeURIComponent(memory.id)}`;
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//REMNANT//Relive//EN',
    'BEGIN:VEVENT',
    `UID:${memory.id}@remnant`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d{3}/g, '')}`,
    `DTSTART:${icsDay(date)}T100000`,
    'DURATION:PT30M',
    ...(repeatsOnDate(memory) ? ['RRULE:FREQ=YEARLY'] : []),
    `SUMMARY:${icsText(`${memory.festivalOrEvent ?? memory.title}: order it again?`)}`,
    `DESCRIPTION:${icsText(`${memory.title} from ${memory.restaurantOrStore}. Open it in the browser where you saved it: ${link}`)}`,
    `URL:${link}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsText(memory.title)}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export function downloadReminder(memory: OrderMemory): void {
  const event = toCalendarEvent(memory, window.location.origin);
  if (!event) return;
  const url = URL.createObjectURL(new Blob([event], { type: 'text/calendar' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'remnant-reminder.ics';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const PENDING_KEY = 'remnant_relive_link';

/** Reads ?relive=<id> from a reminder link. Kept for this tab, because logging in leaves the page. */
export function takeReliveLink(): string | null {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('relive');
  if (id) {
    sessionStorage.setItem(PENDING_KEY, id);
    window.history.replaceState(null, '', window.location.pathname);
  }
  return sessionStorage.getItem(PENDING_KEY);
}

export const clearReliveLink = () => sessionStorage.removeItem(PENDING_KEY);
