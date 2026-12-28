import type { PastChoice } from '../../src/types/relive.js';
import { exactTotal, extrasLast, looksExtra, plainName, splitItems } from './items.js';
import { isAuthError, SwiggyAuthError, SwiggyBusyError, withServer, type ToolCall } from './mcp.js';

/** The only order fields sent to the browser. Addresses, phone numbers and payment details are left out. */
export interface LiveOrder {
  id: string;
  category: 'Food' | 'Instamart';
  store: string;
  storeId?: string;
  area?: string;
  orderedAt: string;
  total: number;
  status: string;
  /** Extras came free with the order, and are listed last. */
  items: { name: string; quantity: number; choice?: PastChoice; isExtra?: boolean }[];
}

const toAmount = (value: unknown) => Number(String(value ?? '').replace(/[^\d.]/g, '')) || 0;

const toPicks = (list: any[] | undefined, idKey: 'variation_id' | 'addon_id') =>
  (list ?? [])
    .filter(pick => pick?.[idKey] !== undefined && pick.group_id !== undefined)
    .map(pick => ({ groupId: String(pick.group_id), id: String(pick[idKey]) }));

function toPastChoice(item: Record<string, any>): PastChoice {
  const itemId = item.menu_item_id ?? item.item_id;
  return {
    itemId: itemId === undefined ? undefined : String(itemId),
    variants: toPicks(item.variants, 'variation_id'),
    addons: toPicks(item.addons, 'addon_id'),
  };
}

export function toFoodOrder(order: Record<string, any>): LiveOrder {
  const reorder = (order.actions ?? []).find((action: any) => action?.reorderMeta?.orderItems?.length);
  const named = (reorder?.reorderMeta.orderItems ?? []).filter((item: any) => item.name);
  const items = named.length
    ? named.map((item: any) => ({ name: plainName(String(item.name)), quantity: Number(item.quantity) || 1, choice: toPastChoice(item) }))
    : splitItems(String(order.orderedItems || 'Food order'));
  return {
    id: `food-${order.orderId}`,
    category: 'Food',
    store: String(order.restaurantName ?? 'Swiggy Food'),
    storeId: order.restaurantId === undefined ? undefined : String(order.restaurantId),
    area: order.restaurantAreaName,
    orderedAt: String(order.orderedTime ?? ''),
    total: toAmount(order.orderTotal),
    status: String(order.orderStatus ?? ''),
    items,
  };
}

/** The bill says what each item cost, so it is asked first. Without one, extras are told by their names. */
export function toInstamartOrder(order: Record<string, any>, bill?: Record<string, any>): LiveOrder {
  const billed = (bill?.items ?? []) as Record<string, any>[];
  const items = ((order.items ?? []) as Record<string, any>[]).map(item => {
    const name = String(item.name);
    const price = billed.find(row => String(row.name).trim() === name.trim())?.finalPrice;
    return { name, quantity: Number(item.quantity) || 1, isExtra: (typeof price === 'number' ? price === 0 : looksExtra(name)) || undefined };
  });
  return {
    id: `im-${order.orderId}`,
    category: 'Instamart',
    store: String(order.storeName || 'Instamart'),
    orderedAt: String(order.createdAt ?? ''),
    total: exactTotal(toAmount(order.totalAmount), bill?.totalBill ?? order.billDetails?.grandTotal),
    status: String(order.currentStatus ?? order.status ?? ''),
    items: extrasLast(items),
  };
}

const fetchFood = (token: string) => withServer('food', token, async call => {
  // get_food_orders needs any saved address to resolve coordinates; it does not filter by it.
  const { addresses = [] } = await call('get_addresses', {});
  if (!addresses.length) return [];
  const { orders = [] } = await call('get_food_orders', { addressId: addresses[0].id, orderCount: 15 });
  return (orders as Record<string, any>[]).map(toFoodOrder);
});

/** Swiggy documents a 15-day window for get_orders, and a cursor for older pages. */
const MAX_INSTAMART_PAGES = 5;
/** Bills are a call each, so only the latest orders get one, and only while it stays quick. */
const MAX_BILLS = 10;
const BILLS_MS = 6_000;

async function fetchBills(call: ToolCall, orders: Record<string, any>[]): Promise<Map<string, Record<string, any>>> {
  const bills = new Map<string, Record<string, any>>();
  const started = Date.now();
  for (const order of orders.slice(0, MAX_BILLS)) {
    if (Date.now() - started > BILLS_MS) break;
    try {
      const id = String(order.orderId);
      bills.set(id, await call('get_order_details', { orderId: id }));
    } catch (error) {
      if (isAuthError(error)) throw error;
      // The orders are still good without their bills, and the next one would most likely fail too.
      console.error('Instamart bill failed:', (error as Error).message);
      break;
    }
  }
  return bills;
}

const fetchInstamart = (token: string) => withServer('im', token, async call => {
  const found = new Map<string, Record<string, any>>();
  let cursor: string | undefined;
  for (let page = 0; page < MAX_INSTAMART_PAGES; page++) {
    let result: Record<string, any>;
    try {
      result = await call('get_orders', cursor ? { count: 20, cursor } : { count: 20 });
    } catch (error) {
      // Keep the pages already loaded, unless the login itself has expired.
      if (page === 0 || isAuthError(error)) throw error;
      console.error('Older Instamart orders failed:', (error as Error).message);
      break;
    }
    for (const order of (result.orders ?? []) as Record<string, any>[]) {
      found.set(String(order.orderId), order);
    }
    const next = result.nextCursor;
    if (!next || next === cursor || result.hasMore === false) break;
    cursor = String(next);
  }
  const bills = await fetchBills(call, [...found.values()]);
  return [...found].map(([id, order]) => toInstamartOrder(order, bills.get(id)));
});

/** Read-only. One server failing doesn't hide the other's orders; both failing is an error. */
export async function fetchLiveOrders(token: string): Promise<{ orders: LiveOrder[]; unavailable: string[] }> {
  const orders: LiveOrder[] = [];
  const unavailable: string[] = [];
  let busy: SwiggyBusyError | undefined;
  // One server at a time, as Swiggy's rate-limit guidance asks.
  for (const [name, load] of [['Food', fetchFood], ['Instamart', fetchInstamart]] as const) {
    try {
      orders.push(...await load(token));
    } catch (error) {
      if (error instanceof SwiggyAuthError) throw error;
      if (error instanceof SwiggyBusyError) busy = error;
      console.error(`${name} orders failed:`, (error as Error).message);
      unavailable.push(name);
    }
  }
  if (unavailable.length === 2) throw busy ?? new Error('No Swiggy server returned orders');
  return { orders, unavailable };
}
