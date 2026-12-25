import type { OrderItem, OrderMemory } from '../types/memory';
import { download } from './download';
import { isSwiggyPhoto } from './photo';

const MOST_MEMORIES = 5000;

export function downloadBackup(memories: OrderMemory[]): void {
  const day = new Date().toLocaleDateString('en-CA');
  download(new Blob([JSON.stringify({ app: 'remnant', version: 1, memories })], { type: 'application/json' }), `remnant-backup-${day}.json`);
}

const isText = (value: unknown): value is string => typeof value === 'string';
const isItem = (item: OrderItem | null) => isText(item?.name) && Number.isFinite(item?.price) && Number.isInteger(item?.quantity) && item!.quantity > 0
  && (item!.image === undefined || (isText(item!.image) && isSwiggyPhoto(item!.image)));

/** Checks everything the screens rely on, because the file may be from anywhere. */
const isMemory = (memory: OrderMemory | null): memory is OrderMemory =>
  Boolean(memory)
  && [memory!.id, memory!.title, memory!.restaurantOrStore, memory!.time, memory!.mood, memory!.weather, memory!.location, memory!.storyNarrative].every(isText)
  && /^\d{4}-\d\d-\d\d$/.test(memory!.date)
  && ['Food', 'Instamart', 'Dineout'].includes(memory!.category)
  && Number.isFinite(memory!.totalAmount)
  && Array.isArray(memory!.items) && memory!.items.every(isItem)
  && [memory!.companions, memory!.vectorTags, memory!.relivedOn ?? []].every(list => Array.isArray(list) && list.every(isText))
  && [memory!.festivalOrEvent, memory!.notes].every(value => value === undefined || isText(value))
  && (memory!.photo === undefined || (isText(memory!.photo) && memory!.photo.startsWith('data:image/jpeg;base64,')));

/** The memories in a backup file, or null if it isn't one. */
export async function readBackup(file: File): Promise<OrderMemory[] | null> {
  try {
    const { app, memories } = JSON.parse(await file.text());
    return app === 'remnant' && Array.isArray(memories) && memories.length <= MOST_MEMORIES && memories.every(isMemory) ? memories : null;
  } catch {
    return null;
  }
}
