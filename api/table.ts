import type { TableRequest, TableRestaurant, TableTime } from '../src/types/table.js';
import { json } from './_lib/oauth.js';
import { respondWithToken } from './_lib/session.js';
import { bookTable, findTables, tableTimes } from './_lib/table.js';

export const maxDuration = 60;

type Body = Record<string, any>;

const isText = (value: unknown, most = 200): value is string => typeof value === 'string' && value.length > 0 && value.length <= most;

/** Inside India, where Dineout works. */
const isPlace = (place: Body | undefined) =>
  Number.isFinite(place?.lat) && Number.isFinite(place?.lng) && place!.lat > 6 && place!.lat < 38 && place!.lng > 68 && place!.lng < 98;

const isRestaurant = (restaurant: Body | undefined): restaurant is TableRestaurant => isPlace(restaurant) && isText(restaurant!.id);

const isTime = (time: Body | undefined): time is TableTime =>
  Number.isInteger(time?.slotId) && isText(time!.itemId) && Number.isInteger(time!.reservationTime) && /^\d{4}-\d\d-\d\d$/.test(time!.date);

/** The Swiggy work for a request, or null if the request isn't valid. */
function workFor(body: Body): ((token: string) => Promise<unknown>) | null {
  const { step, name, place, restaurant, time, guests } = body;
  if (step === 'find') return isText(name) && isPlace(place) ? token => findTables(token, name, place) : null;
  if (!isRestaurant(restaurant)) return null;
  if (step === 'times') return token => tableTimes(token, restaurant);
  if (step === 'book') {
    return isTime(time) && Number.isInteger(guests) && guests >= 1 && guests <= 20
      ? token => bookTable(token, { restaurant, time, guests } satisfies TableRequest)
      : null;
  }
  return null;
}

export async function POST(request: Request): Promise<Response> {
  // SameSite cookies already block other sites. This also blocks other vercel.app pages in older browsers.
  const origin = request.headers.get('origin');
  if (origin && origin.replace(/^https?:\/\//, '') !== request.headers.get('host')) return json({ error: 'forbidden' }, 403);

  const body = await request.json().catch(() => null) as Body | null;
  const work = body && workFor(body);
  if (!work) return json({ error: 'bad_request' }, 400);
  return respondWithToken(request, `Table ${body.step}`, work);
}
