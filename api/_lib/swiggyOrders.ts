import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { SWIGGY_BASE } from './oauth.js';

/** The only order fields sent to the browser. Addresses, phone numbers and payment details are left out. */
export interface LiveOrder {
  id: string;
  category: 'Food' | 'Instamart';
  store: string;
  area?: string;
  orderedAt: string;
  total: number;
  status: string;
  items: { name: string; quantity: number }[];
}

export class SwiggyAuthError extends Error {}

const isAuthError = (error: unknown) => {
  const { code, message } = error as { code?: unknown; message?: string };
  return code === 401 || code === 419 || code === -32001 && !/timed out/i.test(message ?? '') || /\b401\b|invalid_token/.test(message ?? '');
};

async function withServer<T>(server: 'food' | 'im', token: string, run: (call: ToolCall) => Promise<T>): Promise<T> {
  const client = new Client({ name: 'remnant', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(`${SWIGGY_BASE}/${server}`), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  try {
    await client.connect(transport, { timeout: 15_000 });
    return await run(async (name, args) => {
      const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 15_000 });
      return readResult(name, result as ToolResult);
    });
  } catch (error) {
    throw isAuthError(error) ? new SwiggyAuthError('Swiggy session expired') : error;
  } finally {
    await client.close().catch(() => undefined);
  }
}

type ToolCall = (name: string, args: Record<string, unknown>) => Promise<Record<string, any>>;

interface ToolResult {
  isError?: boolean;
  structuredContent?: Record<string, any>;
  content?: { type: string; text?: string }[];
}

/** Reads structuredContent, falling back to the JSON envelope in the first content block. */
export function readResult(name: string, result: ToolResult): Record<string, any> {
  if (result.isError) throw new Error(`${name} returned an error`);
  let payload = result.structuredContent;
  if (!payload || Object.keys(payload).length === 0) {
    try {
      payload = JSON.parse(result.content?.[0]?.text ?? '');
    } catch {
      throw new Error(`${name} returned no readable data`);
    }
  }
  if (!payload || payload.success === false) throw new Error(`${name} was not successful`);
  return payload.data ?? payload;
}

const toAmount = (value: unknown) => Number(String(value ?? '').replace(/[^\d.]/g, '')) || 0;

export function toFoodOrder(order: Record<string, any>): LiveOrder {
  const reorder = (order.actions ?? []).find((action: any) => action?.reorderMeta?.orderItems?.length);
  const named = (reorder?.reorderMeta.orderItems ?? []).filter((item: any) => item.name);
  const items = named.length
    ? named.map((item: any) => ({ name: String(item.name), quantity: Number(item.quantity) || 1 }))
    : [{ name: String(order.orderedItems || 'Food order'), quantity: 1 }];
  return {
    id: `food-${order.orderId}`,
    category: 'Food',
    store: String(order.restaurantName ?? 'Swiggy Food'),
    area: order.restaurantAreaName,
    orderedAt: String(order.orderedTime ?? ''),
    total: toAmount(order.orderTotal),
    status: String(order.orderStatus ?? ''),
    items,
  };
}

export function toInstamartOrder(order: Record<string, any>): LiveOrder {
  return {
    id: `im-${order.orderId}`,
    category: 'Instamart',
    store: String(order.storeName || 'Instamart'),
    orderedAt: String(order.createdAt ?? ''),
    total: toAmount(order.totalAmount),
    status: String(order.currentStatus ?? order.status ?? ''),
    items: (order.items ?? []).map((item: any) => ({ name: String(item.name), quantity: Number(item.quantity) || 1 })),
  };
}

const fetchFood = (token: string) => withServer('food', token, async call => {
  // get_food_orders needs any saved address to resolve coordinates; it does not filter by it.
  const { addresses = [] } = await call('get_addresses', {});
  if (!addresses.length) return [];
  const { orders = [] } = await call('get_food_orders', { addressId: addresses[0].id, orderCount: 15 });
  return (orders as Record<string, any>[]).map(toFoodOrder);
});

const fetchInstamart = (token: string) => withServer('im', token, async call => {
  const { orders = [] } = await call('get_orders', { count: 20 });
  return (orders as Record<string, any>[]).map(toInstamartOrder);
});

/** Read-only. One server failing doesn't hide the other's orders; both failing is an error. */
export async function fetchLiveOrders(token: string): Promise<{ orders: LiveOrder[]; unavailable: string[] }> {
  const orders: LiveOrder[] = [];
  const unavailable: string[] = [];
  // One server at a time, as Swiggy's rate-limit guidance asks.
  for (const [name, load] of [['Food', fetchFood], ['Instamart', fetchInstamart]] as const) {
    try {
      orders.push(...await load(token));
    } catch (error) {
      if (error instanceof SwiggyAuthError) throw error;
      console.error(`${name} orders failed:`, (error as Error).message);
      unavailable.push(name);
    }
  }
  if (unavailable.length === 2) throw new Error('No Swiggy server returned orders');
  return { orders, unavailable };
}
