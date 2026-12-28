import { useEffect, useRef, useState } from 'react';
import type { OrderMemory } from '../types/memory';
import { PHOTO_ITEMS, PHOTO_ORDERS, type PhotoOrder } from '../types/photo';
import { ask, BusyError } from '../utils/ask';
import { loadImage } from '../utils/photo';

/** The photos Swiggy has of what was in each order, by item name, and the exact total when the bill has it. */
export type OrderPhotos = Record<string, { byName: Record<string, string>; total?: number }>;

/** Photos can wait, so at Swiggy's limit they leave it alone for a while, and what the person does goes first. */
const BREAK_MS = 45_000;
const MOST_BREAKS = 4;

const CACHE_KEY = 'remnant_photos_by_name';

/** Remembered until the tab closes, so a reload doesn't ask Swiggy again. */
const readCache = (): OrderPhotos => {
  try {
    return JSON.parse(sessionStorage.getItem(CACHE_KEY) ?? '{}') as OrderPhotos;
  } catch {
    return {};
  }
};

const isFromSwiggy = (memory: OrderMemory) => /^(food|im)-[\w-]+$/.test(memory.id) && memory.items.length > 0;
const isMissing = (memory: OrderMemory) => isFromSwiggy(memory) && !memory.items.some(item => item.image);

const toRequest = (memory: OrderMemory): PhotoOrder => ({
  id: memory.id,
  storeId: memory.storeId,
  total: memory.totalAmount,
  items: memory.items.filter(item => !item.isExtra).slice(0, PHOTO_ITEMS).map(({ name, choice }) => ({ name: name.slice(0, 200), itemId: choice?.itemId })),
});

/** A photo that doesn't open is the same as no photo. */
const checked = async (url: string | null) => {
  if (!url) return null;
  return loadImage(url).then(() => url).catch(() => null);
};

async function askFor(memories: OrderMemory[]): Promise<{ found: OrderPhotos; isBusy: boolean }> {
  const { photos, totals, isBusy } = await ask<{ photos: Record<string, (string | null)[]>; totals: Record<string, number>; isBusy: boolean }>('/api/photos', { body: { orders: memories.map(toRequest) } });
  const found = Object.fromEntries(await Promise.all(Object.entries(photos).map(async ([id, urls]) => {
    // Swiggy doesn't always list an order's items the same way round, so each photo is kept with its name.
    const names = toRequest(memories.find(memory => memory.id === id)!).items.map(item => item.name);
    const opened = await Promise.all(urls.map(checked));
    return [id, { byName: Object.fromEntries(opened.flatMap((url, i) => (url ? [[names[i], url]] : []))), total: totals[id] }] as const;
  })));
  return { found, isBusy };
}

/** Finds Swiggy's photos for the orders on screen: the one being looked at first, then the others a few at a time. */
export function useOrderPhotos(memories: OrderMemory[], shownId: string | undefined, isOn: boolean): { photos: OrderPhotos; isWaiting: (id: string) => boolean } {
  const [photos, setPhotos] = useState<OrderPhotos>(readCache);
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const isBusy = useRef(false);
  const breaks = useRef(0);
  const [, setTurn] = useState(0);

  const wanted = isOn ? memories.filter(memory => isMissing(memory) && !photos[memory.id] && !failed.has(memory.id)) : [];

  useEffect(() => {
    if (isBusy.current || wanted.length === 0) return;
    const first = wanted.find(memory => memory.id === shownId);
    const next = first ? [first] : wanted.slice(0, PHOTO_ORDERS);
    isBusy.current = true;
    askFor(next)
      .catch(error => {
        console.warn('Photos of the dishes are missing:', error);
        return { found: {} as OrderPhotos, isBusy: error instanceof BusyError };
      })
      .then(async ({ found, isBusy: needsBreak }) => {
        setPhotos(last => {
          const all = { ...last, ...found };
          try {
            sessionStorage.setItem(CACHE_KEY, JSON.stringify(all));
          } catch {
            // Without storage they are looked up again after a reload.
          }
          return all;
        });
        if (needsBreak && breaks.current < MOST_BREAKS) {
          breaks.current += 1;
          await new Promise(resolve => { setTimeout(resolve, BREAK_MS); });
          isBusy.current = false;
          // The ones found just now already brought this around again, too early to ask.
          setTurn(last => last + 1);
          return;
        }
        setFailed(last => new Set([...last, ...next.filter(memory => !found[memory.id]).map(memory => memory.id)]));
        isBusy.current = false;
      });
  });

  const waitingIds = new Set(wanted.map(memory => memory.id));
  return { photos, isWaiting: id => waitingIds.has(id) };
}

export const clearPhotoCache = () => {
  try {
    sessionStorage.removeItem(CACHE_KEY);
  } catch {
    // Nothing was kept.
  }
};
