/** Shapes shared by /api/table and the table booking screen. */

export interface Place {
  lat: number;
  lng: number;
}

export interface TableRestaurant extends Place {
  id: string;
  name: string;
  area?: string;
  rating?: string;
  costForTwo?: string;
  distance?: string;
}

/** A time with a table that costs nothing to book. The ids go back to Swiggy unchanged. */
export interface TableTime {
  slotId: number;
  itemId: string;
  reservationTime: number;
  /** YYYY-MM-DD in India. */
  date: string;
  label: string;
  meal: string;
  offer?: string;
}

export interface TableTimes {
  times: TableTime[];
  /** Swiggy has tables here that must be paid for first, which this app doesn't book. */
  hasPaid: boolean;
}

export interface TableRequest {
  restaurant: TableRestaurant;
  time: TableTime;
  guests: number;
}

export interface TableBooking {
  orderId: string;
  status?: string;
  address?: string;
}

export type BookResult =
  | { state: 'booked'; booking: TableBooking }
  /** Someone else got the table, or it now costs money. Nothing was booked. */
  | { state: 'gone' }
  /** Swiggy gave no clear answer, so the booking may exist. Never retried automatically. */
  | { state: 'unclear'; message?: string }
  | { state: 'problem'; message: string };
