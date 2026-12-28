import type { BookResult, Place, TableBooking, TableRequest, TableRestaurant, TableTime, TableTimes } from '../types/table';
import { ask, SignedOutError } from '../utils/ask';

/** The steps of booking a table. The practice run answers them without contacting Swiggy. */
export interface TableSteps {
  find(name: string, place: Place): Promise<{ restaurants: TableRestaurant[] }>;
  times(restaurant: TableRestaurant): Promise<TableTimes>;
  book(request: TableRequest): Promise<BookResult>;
}

const send = <T>(body: Record<string, unknown>, canRepeat = false) => ask<T>('/api/table', { body, canRepeat });

export const liveTable: TableSteps = {
  find: (name, place) => send({ step: 'find', name, place }, true),
  times: restaurant => send({ step: 'times', restaurant }, true),
  // Any failure to get an answer may still have booked the table.
  book: request => send<BookResult>({ step: 'book', ...request }).catch(error => {
    if (error instanceof SignedOutError) throw error;
    return { state: 'unclear' };
  }),
};

const pause = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms); });
const inIndia = (date: Date, options: Intl.DateTimeFormatOptions) => date.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', ...options });

/** Lets someone try booking with the sample orders. It never contacts Swiggy, and the screen says so. */
export const practiceTable: TableSteps = {
  async find(name, place) {
    await pause(900);
    return { restaurants: [{ ...place, id: 'practice', name }] };
  },
  async times() {
    await pause(700);
    const times: TableTime[] = [];
    for (let day = 1; day <= 6; day += 1) {
      const date = new Date(Date.now() + day * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      for (const [meal, clock] of [['Lunch', '13:00'], ['Lunch', '14:00'], ['Dinner', '19:30'], ['Dinner', '20:00'], ['Dinner', '21:00']]) {
        const at = new Date(`${date}T${clock}:00+05:30`);
        times.push({
          slotId: times.length,
          itemId: 'practice',
          reservationTime: at.getTime() / 1000,
          date,
          label: inIndia(at, { hour: 'numeric', minute: '2-digit' }),
          meal,
        });
      }
    }
    return { times, hasPaid: false };
  },
  async book() {
    await pause(900);
    return { state: 'booked', booking: { orderId: '' } };
  },
};

export const CITIES: Record<string, Place> = {
  Bangalore: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
  Kolkata: { lat: 22.5726, lng: 88.3639 },
  Gurgaon: { lat: 28.4595, lng: 77.0266 },
  Noida: { lat: 28.5355, lng: 77.391 },
  Ahmedabad: { lat: 23.0225, lng: 72.5714 },
  Jaipur: { lat: 26.9124, lng: 75.7873 },
  Chandigarh: { lat: 30.7333, lng: 76.7794 },
  Lucknow: { lat: 26.8467, lng: 80.9462 },
  Goa: { lat: 15.4909, lng: 73.8278 },
  Kochi: { lat: 9.9312, lng: 76.2673 },
  Indore: { lat: 22.7196, lng: 75.8577 },
};

/** The dates a calendar file needs, for a table that lasts about two hours. */
export function bookingEvent({ restaurant, time, guests }: TableRequest, booking: TableBooking, now = new Date()): string {
  const stamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const words = (value: string) => value.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
  const start = new Date(time.reservationTime * 1000);
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//REMNANT//Table//EN',
    'BEGIN:VEVENT',
    `UID:table-${booking.orderId}@remnant`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(start)}`,
    'DURATION:PT2H',
    `SUMMARY:${words(`Table for ${guests} at ${restaurant.name}`)}`,
    ...(booking.address ? [`LOCATION:${words(booking.address)}`] : []),
    `DESCRIPTION:${words(`Swiggy Dineout booking ${booking.orderId}`)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${words(`Table at ${restaurant.name}`)}`,
    'TRIGGER:-PT2H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}
