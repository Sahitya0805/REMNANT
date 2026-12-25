import type { BookResult, Place, TableRequest, TableRestaurant, TableTime, TableTimes } from '../../src/types/table.js';
import { likeness } from './match.js';
import { SwiggyAuthError, SwiggyToolError, withServer, type ToolCall } from './mcp.js';

type Data = Record<string, any>;

const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);

/** Swiggy's own words for "nothing was booked". Any other failure may have booked the table. */
const NOT_BOOKED = /SLOT_UNAVAILABLE|RESTAURANT_NOT_BOOKABLE|BOOKING_WINDOW_CLOSED/i;

/** Restaurants on Dineout with this name, best match first. */
export function findTables(token: string, name: string, { lat, lng }: Place): Promise<{ restaurants: TableRestaurant[] }> {
  return withServer('dineout', token, async call => {
    const found = await call('search_restaurants_dineout', { query: name, latitude: lat, longitude: lng, limit: 10 });
    // Follow-up calls need the coordinates Swiggy settled on.
    const at = { lat: Number(found.latitude ?? lat), lng: Number(found.longitude ?? lng) };
    const restaurants = ((found.restaurants ?? []) as Data[])
      .filter(row => row.id !== undefined && row.name)
      // Branches add words ("Toit Brewpub" and "Toit"), so either name may be the longer one.
      .map(row => ({ row, score: Math.max(likeness(name, String(row.name)), likeness(String(row.name), name)) }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .map(({ row }): TableRestaurant => ({
        ...at,
        id: String(row.id),
        name: String(row.name),
        area: text(row.locality) ?? text(row.area),
        rating: text(row.rating?.value),
        costForTwo: text(row.costForTwo),
        distance: text(row.distance),
      }));
    return { restaurants };
  });
}

const todayInIndia = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

async function readTimes(call: ToolCall, { id, lat, lng }: TableRestaurant, from: string): Promise<TableTimes> {
  const { slots = [] } = await call('get_available_slots', { restaurantId: id, date: from, latitude: lat, longitude: lng }, 25_000);
  let hasPaid = false;
  const times = (slots as Data[]).flatMap((slot): TableTime[] => {
    const reservationTime = Number(slot.reservationTime);
    if (!(Number(slot.availableInventory) > 0) || reservationTime * 1000 <= Date.now()) return [];
    const open = ((slot.deals ?? []) as Data[]).filter(deal => !deal.soldOut && !(Number(deal.availableInventory ?? 1) <= 0));
    // Free only when Swiggy says so, and shows no price.
    const free = open.find(deal => deal.isFree === true && !(Number(deal.bookingPrice) > 0) && deal.itemId && deal.slotId !== undefined);
    if (open.some(deal => deal !== free && deal.isFree !== true)) hasPaid = true;
    if (!free) return [];
    return [{
      slotId: Number(free.slotId),
      itemId: String(free.itemId),
      reservationTime,
      date: text(slot.dateStr) ?? new Date(reservationTime * 1000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
      label: String(slot.displayTime),
      meal: text(slot.slotGroupName) ?? 'Tables',
      offer: Number(free.discountPercentage) > 0 ? `${free.discountPercentage}% off` : undefined,
    }];
  });
  return { times: times.sort((a, b) => a.reservationTime - b.reservationTime), hasPaid };
}

/** Free tables over the next seven days. */
export const tableTimes = (token: string, restaurant: TableRestaurant): Promise<TableTimes> =>
  withServer('dineout', token, call => readTimes(call, restaurant, todayInIndia()));

/** Books one free table, after checking that it is still there and still free. */
export function bookTable(token: string, { restaurant, time, guests }: TableRequest): Promise<BookResult> {
  return withServer('dineout', token, async (call): Promise<BookResult> => {
    const { times } = await readTimes(call, restaurant, time.date);
    const isThere = times.some(other => other.slotId === time.slotId && other.itemId === time.itemId && other.reservationTime === time.reservationTime);
    if (!isThere) return { state: 'gone' };

    let booking: Data;
    try {
      booking = await call('book_table', {
        restaurantId: restaurant.id,
        slotId: time.slotId,
        itemId: time.itemId,
        reservationTime: time.reservationTime,
        guestCount: guests,
        latitude: restaurant.lat,
        longitude: restaurant.lng,
      }, 25_000);
    } catch (error) {
      const detail = error instanceof SwiggyToolError ? error.detail : undefined;
      if (NOT_BOOKED.test(detail ?? '')) return { state: 'gone' };
      console.error('Booking a table gave no clear answer:', (error as Error).message);
      return { state: 'unclear', message: detail };
    }
    if (!booking.orderId || booking.status === 'PENDING_PAYMENT') return { state: 'unclear' };

    const orderId = String(booking.orderId);
    const status = await call('get_booking_status', { orderId }).catch((): Data => ({}));
    return {
      state: 'booked',
      booking: { orderId, status: text(status.status) ?? text(booking.status), address: text(status.restaurantLocation) ?? text(booking.restaurantLocation) },
    };
  }).catch((error): BookResult => {
    if (error instanceof SwiggyAuthError) throw error;
    // Everything that can fail after the booking call is handled above, so nothing has been booked here.
    console.error('Table checks failed:', (error as Error).message);
    return { state: 'problem', message: "Swiggy didn't answer the last check, so no table was booked. Please try again." };
  });
}
