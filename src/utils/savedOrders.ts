import { extrasLast, looksExtra, splitItems } from '../../api/_lib/items';
import { titleFor } from './heading';
import type { OrderMemory } from '../types/memory';

const DB_NAME = 'remnant';
const STORE = 'saved_orders';
const CONSENT_KEY = 'remnant_save_consent';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

/** Orders saved before several dishes on one line were told apart. */
function withSplitItems(memory: OrderMemory): OrderMemory {
  const [only, ...others] = memory.items;
  if (!only || others.length || only.choice || !memory.id.startsWith('food-')) return memory;
  const items = splitItems(only.name).map(item => ({ ...item, price: 0 }));
  if (items.length === 1 && items[0].name === only.name) return memory;
  return { ...memory, title: titleFor(items), items: items.length === 1 ? [{ ...only, ...items[0] }] : items };
}

/** Orders saved before free extras were told apart. */
function withExtrasLast(memory: OrderMemory): OrderMemory {
  if (!memory.id.startsWith('im-') || memory.items.some(item => item.isExtra)) return memory;
  return { ...memory, items: extrasLast(memory.items.map(item => (looksExtra(item.name) ? { ...item, isExtra: true } : item))) };
}

/** Orders the user chose to keep, with their notes and photo. Stored only in this browser. */
export const SavedOrders = {
  all: async () => (await run<OrderMemory[]>('readonly', store => store.getAll())).map(withSplitItems).map(withExtrasLast),
  save: (memory: OrderMemory) => run('readwrite', store => store.put(memory)),
  remove: (id: string) => run('readwrite', store => store.delete(id)),
  clear: () => run('readwrite', store => store.clear()),

  hasConsent: () => localStorage.getItem(CONSENT_KEY) !== null,
  recordConsent: () => localStorage.setItem(CONSENT_KEY, new Date().toISOString()),
  withdrawConsent: () => localStorage.removeItem(CONSENT_KEY),
};
