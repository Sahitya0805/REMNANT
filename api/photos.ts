import type { PhotoOrder } from '../src/types/photo.js';
import { json } from './_lib/oauth.js';
import { findPhotos } from './_lib/photos.js';
import { respondWithToken } from './_lib/session.js';

export const maxDuration = 60;

const MOST = 4;

const isText = (value: unknown, most = 200): value is string => typeof value === 'string' && value.length > 0 && value.length <= most;
const isMaybeText = (value: unknown) => value === undefined || isText(value);
const isList = (value: unknown): value is any[] => Array.isArray(value) && value.length > 0 && value.length <= MOST;

const isOrder = (order: any): order is PhotoOrder =>
  isText(order?.id) && /^(food|im)-[\w-]+$/.test(order.id) && isMaybeText(order.storeId)
  && (order.total === undefined || Number.isFinite(order.total))
  && isList(order.items) && order.items.every((item: any) => isText(item?.name) && isMaybeText(item.itemId));

export async function POST(request: Request): Promise<Response> {
  // SameSite cookies already block other sites. This also blocks other vercel.app pages in older browsers.
  const origin = request.headers.get('origin');
  if (origin && origin.replace(/^https?:\/\//, '') !== request.headers.get('host')) return json({ error: 'forbidden' }, 403);

  const body = await request.json().catch(() => null) as { orders?: unknown } | null;
  const orders = body?.orders;
  if (!isList(orders) || !orders.every(isOrder)) return json({ error: 'bad_request' }, 400);
  return respondWithToken(request, 'Photos request', token => findPhotos(token, orders));
}
