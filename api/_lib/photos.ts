import type { PhotoOrder } from '../../src/types/photo.js';
import { exactTotal, photoUrl, plainName } from './items.js';
import { likeness, sameName } from './match.js';
import { isAuthError, SwiggyAuthError, SwiggyBusyError, withServer, type ToolCall } from './mcp.js';

type Data = Record<string, any>;

/** Swiggy may need an address the restaurant delivers to before it shows the menu. */
const ADDRESSES_TO_TRY = 3;
/** Past this point the rest are left without a photo, to be asked for again another time. */
const BUDGET_MS = 40_000;

/** Only the same dish counts, not one that is merely close: every word both ways. */
const isSameDish = (a: string, b: string) =>
  sameName(plainName(a), plainName(b)) || (likeness(plainName(a), plainName(b)) === 1 && likeness(plainName(b), plainName(a)) === 1);

/** Leaves one lookup empty instead of losing them all, unless the login has expired or Swiggy wants a break. */
async function rowsFrom(call: ToolCall, tool: string, args: Data, pick: (result: Data) => Data[] | undefined): Promise<Data[]> {
  try {
    return pick(await call(tool, args)) ?? [];
  } catch (error) {
    if (isAuthError(error) || error instanceof SwiggyBusyError) throw error;
    console.error(`${tool} for a photo failed:`, (error as Error).message);
    return [];
  }
}

const swiggyId = (order: PhotoOrder) => order.id.replace(/^(food|im)-/, '');

async function foodPhotos(call: ToolCall, order: PhotoOrder, addresses: () => Promise<Data[]>, isLate: () => boolean, onTotal: (total: number) => void): Promise<(string | null)[]> {
  // The order itself remembers the photo each dish had, and its bill in full.
  const ordered = await rowsFrom(call, 'get_food_order_details', { orderId: swiggyId(order) }, result => {
    const details = result.order ?? result;
    if (order.total !== undefined) onTotal(exactTotal(order.total, details.order_total));
    return details.order_items;
  });
  const photos = order.items.map(item => photoUrl(ordered.find(row => isSameDish(item.name, String(row.name)))?.image_id));

  for (const [i, item] of order.items.entries()) {
    if (photos[i] || !order.storeId) continue;
    for (const address of (await addresses()).slice(0, ADDRESSES_TO_TRY)) {
      if (isLate()) return photos;
      const rows = (await rowsFrom(call, 'search_menu', { addressId: address.id, query: plainName(item.name), restaurantIdOfAddedItem: order.storeId }, result => result.items))
        .filter(row => row.restaurant_id === undefined || String(row.restaurant_id) === order.storeId);
      const row = rows.find(each => item.itemId !== undefined && String(each.menu_item_id) === item.itemId) ?? rows.find(each => isSameDish(item.name, String(each.name)));
      photos[i] = photoUrl(row?.imageUrl);
      // The menu answered, so another address would say the same.
      if (rows.length) break;
    }
  }
  return photos;
}

async function instamartPhotos(call: ToolCall, order: PhotoOrder, addresses: () => Promise<Data[]>, isLate: () => boolean): Promise<(string | null)[]> {
  const photos: (string | null)[] = [];
  for (const item of order.items) {
    const [address] = isLate() ? [] : await addresses();
    const products = address ? await rowsFrom(call, 'search_products', { addressId: address.id, query: plainName(item.name) }, result => result.products) : [];
    const variations = products.flatMap(product => (product.variations ?? []).map((variation: Data) => ({ ...variation, name: String(variation.displayName || product.displayName) }))) as Data[];
    photos.push(photoUrl(variations.find(variation => variation.imageUrl && isSameDish(item.name, variation.name))?.imageUrl));
  }
  return photos;
}

/**
 * Swiggy's own photos of what was in each order, in the same order as the items. Read-only.
 * Photos can wait, so at Swiggy's limit this stops at once and leaves the rest for later.
 */
export async function findPhotos(token: string, orders: PhotoOrder[]): Promise<{ photos: Record<string, (string | null)[]>; totals: Record<string, number>; isBusy: boolean }> {
  const started = Date.now();
  const isLate = () => Date.now() - started > BUDGET_MS;
  const photos: Record<string, (string | null)[]> = {};
  const totals: Record<string, number> = {};
  for (const [server, prefix, find] of [['food', 'food-', foodPhotos], ['im', 'im-', instamartPhotos]] as const) {
    const mine = orders.filter(order => order.id.startsWith(prefix));
    if (!mine.length) continue;
    try {
      await withServer(server, token, async call => {
        let saved: Promise<Data[]> | undefined;
        const addresses = () => (saved ??= rowsFrom(call, 'get_addresses', {}, result => result.addresses));
        for (const order of mine) {
          if (isLate()) return;
          photos[order.id] = await find(call, order, addresses, isLate, total => { totals[order.id] = total; });
        }
      }, undefined, 0);
    } catch (error) {
      if (error instanceof SwiggyAuthError) throw error;
      if (error instanceof SwiggyBusyError) return { photos, totals, isBusy: true };
      console.error(`${server} photos failed:`, (error as Error).message);
    }
  }
  return { photos, totals, isBusy: false };
}
