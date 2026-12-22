import type { OrderMemory } from '../types/memory';
import { INITIAL_ORDER_MEMORIES } from '../data/initialOrders';

const CUSTOM_STORAGE_KEY = 'remnant_custom_memories';
const LEGACY_MEMORIES_KEY = 'remnant_user_memories';
const LEGACY_PHONE_KEY = 'remnant_user_phone';
const LEGACY_SIMULATED_SYNC_TITLE = 'Midnight Brownie Sundae Craving';

const readList = (key: string): OrderMemory[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

/** Memories the user typed in. Swiggy orders they chose to keep are in savedOrders.ts. */
export const StorageUtils = {
  getCustomMemories(): OrderMemory[] {
    return readList(CUSTOM_STORAGE_KEY);
  },

  addCustomMemory(memory: OrderMemory): OrderMemory[] {
    const updated = [memory, ...this.getCustomMemories()];
    localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  },

  removeCustomMemory(id: string): OrderMemory[] {
    const updated = this.getCustomMemories().filter(memory => memory.id !== id);
    localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  },

  clearCustomMemories(): void {
    localStorage.removeItem(CUSTOM_STORAGE_KEY);
  },

  /** Earlier versions stored sample, simulated and typed-in memories together. Keeps only the typed-in ones. */
  migrateLegacy(): void {
    if (localStorage.getItem(LEGACY_MEMORIES_KEY) !== null) {
      const sampleIds = new Set(INITIAL_ORDER_MEMORIES.map(memory => memory.id));
      const typedIn = readList(LEGACY_MEMORIES_KEY)
        .filter(memory => !sampleIds.has(memory.id) && memory.title !== LEGACY_SIMULATED_SYNC_TITLE);
      if (typedIn.length) {
        localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify([...typedIn, ...this.getCustomMemories()]));
      }
      localStorage.removeItem(LEGACY_MEMORIES_KEY);
    }
    localStorage.removeItem(LEGACY_PHONE_KEY);
  },
};
