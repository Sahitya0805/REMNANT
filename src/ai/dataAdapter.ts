import type { OrderCategory, OrderMemory } from '../types/memory';
import type { PastChoice } from '../types/relive';
import { ask, BusyError, SignedOutError, SwiggyDownError } from '../utils/ask';
import { titleFor } from '../utils/heading';
import { forgetAddresses } from './relive';
import { NOT_RECORDED } from './semanticSearch';

/** One order as returned by /api/orders (see api/_lib/swiggyOrders.ts). */
export interface LiveOrder {
  id: string;
  category: Extract<OrderCategory, 'Food' | 'Instamart'>;
  store: string;
  storeId?: string;
  area?: string;
  orderedAt: string;
  total: number;
  status: string;
  items: { name: string; quantity: number; choice?: PastChoice; isExtra?: boolean }[];
}

export type SyncResult =
  | { state: 'live'; memories: OrderMemory[]; unavailable: string[] }
  | { state: 'signed_out' }
  | { state: 'error'; isBusy: boolean; reason?: string };

function parseOrderedAt(value: string): Date | null {
  const epoch = /^\d{10,13}$/.test(value) ? Number(value) * (value.length === 10 ? 1000 : 1) : NaN;
  const date = new Date(Number.isNaN(epoch) ? value : epoch);
  if (Number.isNaN(date.getTime())) return null;
  // Without a year ("December 18, 8:05 PM") browsers assume 2001. Use the latest past occurrence.
  if (date.getFullYear() < 2014) {
    const now = new Date();
    date.setFullYear(now.getFullYear());
    if (date > now) date.setFullYear(now.getFullYear() - 1);
  }
  return date;
}

/**
 * Turns a real order into a memory. Swiggy doesn't know the mood, weather or occasion,
 * so those stay "Not recorded" instead of being guessed.
 */
export function toMemory(order: LiveOrder): OrderMemory {
  const when = parseOrderedAt(order.orderedAt);
  const ist = { timeZone: 'Asia/Kolkata' } as const;
  const date = when ? when.toLocaleDateString('en-CA', ist) : order.orderedAt || 'Unknown date';
  const time = when ? when.toLocaleTimeString('en-GB', { ...ist, hour: '2-digit', minute: '2-digit' }) : '';
  const names = order.items.map(item => item.name);

  return {
    id: order.id,
    title: titleFor(order.items) || order.store,
    restaurantOrStore: order.store,
    storeId: order.storeId,
    category: order.category,
    date,
    time,
    totalAmount: order.total,
    items: order.items.map(item => ({ ...item, price: 0 })),
    mood: NOT_RECORDED,
    weather: NOT_RECORDED,
    location: order.area || NOT_RECORDED,
    companions: [],
    budgetTier: order.total < 350 ? 'Budget' : order.total < 1000 ? 'Moderate' : 'Premium',
    rating: 0,
    storyNarrative: `You ordered ${names.join(', ') || 'items'} from ${order.store}${time ? ` at ${time}` : ''}.`,
    vectorTags: [order.store, order.category, order.area ?? '', ...names].map(tag => tag.toLowerCase()).filter(Boolean),
  };
}

export async function fetchSwiggyMemories(): Promise<SyncResult> {
  try {
    const { orders, unavailable } = await ask<{ orders: LiveOrder[]; unavailable: string[] }>('/api/orders', { canRepeat: true });
    const memories = orders.map(toMemory).sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
    return { state: 'live', memories, unavailable };
  } catch (error) {
    return error instanceof SignedOutError ? { state: 'signed_out' } : { state: 'error', isBusy: error instanceof BusyError, reason: error instanceof SwiggyDownError ? error.reason : undefined };
  }
}

export async function logoutOfSwiggy(): Promise<void> {
  forgetAddresses();
  await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
}
