import { useEffect, useRef, useState } from 'react';
import type { OrderMemory } from '../types/memory';
import { PHOTO_ITEMS, PHOTO_ORDERS, type PhotoOrder } from '../types/photo';
import { loadImage } from '../utils/photo';

/** One photo for each of the first few items, or null if Swiggy has none, and the exact total when the bill has it. */
export type OrderPhotos = Record<string, { urls: (string | null)[]; total?: number }>;

const CACHE_KEY = 'remnant_order_photos';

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
  // Extras are listed last, so leaving them out keeps the photos lined up with the items.
  items: memory.items.filter(item => !item.isExtra).slice(0, PHOTO_ITEMS).map(({ name, choice }) => ({ name: name.slice(0, 200), itemId: choice?.itemId })),
});

/** A photo that doesn't open is the same as no photo. */
const checked = async (url: string | null) => {
  if (!url) return null;
  return loadImage(url).then(() => url).catch(() => null);
};

async function askFor(memories: OrderMemory[]): Promise<OrderPhotos> {
  const response = await fetch('/api/photos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orders: memories.map(toRequest) }),
  });
  if (!response.ok) throw new Error(`Photos failed (${response.status})`);
  const { photos, totals } = await response.json() as { photos: Record<string, (string | null)[]>; totals: Record<string, number> };
  return Object.fromEntries(await Promise.all(Object.entries(photos).map(async ([id, urls]) => [id, { urls: await Promise.all(urls.map(checked)), total: totals[id] }] as const)));
}

/** Finds Swiggy's photos for the orders on screen: the one being looked at first, then the others a few at a time. */
export function useOrderPhotos(memories: OrderMemory[], shownId: string | undefined, isOn: boolean): { photos: OrderPhotos; isWaiting: (id: string) => boolean } {
  const [photos, setPhotos] = useState<OrderPhotos>(readCache);
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const isBusy = useRef(false);

  const wanted = isOn ? memories.filter(memory => isMissing(memory) && !photos[memory.id] && !failed.has(memory.id)) : [];

  useEffect(() => {
    if (isBusy.current || wanted.length === 0) return;
    const first = wanted.find(memory => memory.id === shownId);
    const next = first ? [first] : wanted.slice(0, PHOTO_ORDERS);
    isBusy.current = true;
    askFor(next)
      .catch(error => {
        console.warn('Photos of the dishes are missing:', error);
        return {} as OrderPhotos;
      })
      .then(found => {
        setPhotos(last => {
          const all = { ...last, ...found };
          try {
            sessionStorage.setItem(CACHE_KEY, JSON.stringify(all));
          } catch {
            // Without storage they are looked up again after a reload.
          }
          return all;
        });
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
