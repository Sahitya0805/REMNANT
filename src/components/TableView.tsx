import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { BusyError, SignedOutError, useIsWaitingForSwiggy } from '../utils/ask';
import { bookingEvent, CITIES, liveTable, practiceTable } from '../ai/table';
import type { OrderMemory } from '../types/memory';
import type { Place, TableBooking, TableRestaurant, TableTime, TableTimes } from '../types/table';
import { download } from '../utils/download';
import { headingFor } from '../utils/heading';
import { PoweredBy } from './PoweredBy';

interface TableViewProps {
  memory: OrderMemory;
  isSample: boolean;
  /** The table is booked, and the dish has left. */
  isSent: boolean;
  onBooked: () => void;
  onClose: () => void;
}

const ACTION = 'line-action is-inline';
const CITY_KEY = 'remnant_city';

const dayName = (date: string, style: 'short' | 'long') =>
  new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { weekday: style, day: 'numeric', month: style });

const cityOf = (memory: OrderMemory) =>
  Object.keys(CITIES).find(city => memory.location.toLowerCase().includes(city.toLowerCase())) ?? localStorage.getItem(CITY_KEY) ?? '';

/** Goes back to a remembered place: find it on Dineout, pick a free table, and book it only after a yes. */
export const TableView: React.FC<TableViewProps> = ({ memory, isSample, isSent, onBooked, onClose }) => {
  const [city, setCity] = useState(() => cityOf(memory));
  const [locating, setLocating] = useState<'idle' | 'busy' | 'failed'>('idle');
  const [restaurants, setRestaurants] = useState<TableRestaurant[] | null>(null);
  const [restaurant, setRestaurant] = useState<TableRestaurant | null>(null);
  const [tables, setTables] = useState<TableTimes | null>(null);
  const [date, setDate] = useState('');
  const [time, setTime] = useState<TableTime | null>(null);
  const [guests, setGuests] = useState(memory.companions.includes('Solo') ? 1 : 2);
  const [busy, setBusy] = useState<'finding' | 'times' | 'booking' | null>(null);
  const [notice, setNotice] = useState('');
  const [unclear, setUnclear] = useState<string | null>(null);
  const [booking, setBooking] = useState<TableBooking | null>(null);
  const [failure, setFailure] = useState<'signed_out' | 'busy' | 'unavailable' | null>(null);
  const retry = useRef<() => void>(() => undefined);

  const steps = isSample ? practiceTable : liveTable;
  const isWaiting = useIsWaitingForSwiggy();
  const isBooking = busy === 'booking';

  const run = useCallback(async (kind: 'finding' | 'times' | 'booking', work: () => Promise<void>) => {
    setBusy(kind);
    setFailure(null);
    retry.current = () => void run(kind, work);
    try {
      await work();
    } catch (error) {
      setFailure(error instanceof SignedOutError ? 'signed_out' : error instanceof BusyError ? 'busy' : 'unavailable');
    } finally {
      setBusy(null);
    }
  }, []);

  const showTimes = (at: TableRestaurant) => {
    setRestaurant(at);
    setTables(null);
    setTime(null);
    return run('times', async () => {
      const found = await steps.times(at);
      setTables(found);
      setDate(found.times[0]?.date ?? '');
    });
  };

  const find = (place: Place) => {
    setRestaurants(null);
    setRestaurant(null);
    setNotice('');
    void run('finding', async () => {
      const found = await steps.find(memory.restaurantOrStore, place);
      setRestaurants(found.restaurants);
      if (found.restaurants.length === 1) await showTimes(found.restaurants[0]);
    });
  };

  const findInCity = (name: string) => {
    setCity(name);
    if (!CITIES[name]) return;
    localStorage.setItem(CITY_KEY, name);
    find(CITIES[name]);
  };

  const findNearMe = () => {
    if (!navigator.geolocation) {
      setLocating('failed');
      return;
    }
    setLocating('busy');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating('idle');
        setCity('');
        find({ lat: coords.latitude, lng: coords.longitude });
      },
      () => setLocating('failed'),
      { timeout: 10_000, maximumAge: 600_000 },
    );
  };

  const book = () => {
    if (!restaurant || !time || isBooking) return;
    setNotice('');
    void run('booking', async () => {
      const result = await steps.book({ restaurant, time, guests });
      if (result.state === 'booked') {
        setBooking(result.booking);
        onBooked();
      } else if (result.state === 'gone') {
        setNotice('That table was just taken, and nothing was booked. Here are the times left.');
        await showTimes(restaurant);
      } else if (result.state === 'problem') {
        setNotice(result.message);
      } else {
        setUnclear(result.message ?? '');
      }
    });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !isBooking) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isBooking, onClose]);

  const dates = [...new Set(tables?.times.map(each => each.date))];
  const shown = tables?.times.filter(each => each.date === date) ?? [];
  const isDone = Boolean(booking) || unclear !== null;

  return (
    <div role="dialog" aria-modal="true" aria-label={`Book a table at ${memory.restaurantOrStore}`} className={`order-panel ${isSent ? 'is-sent' : ''}`}>
      <div className="bar">
        <span className="font-semibold">Remnant</span>
        {!isBooking && <span className="bar-end"><button onClick={onClose}>Close</button></span>}
      </div>
      <div className="order-scroll space-y-6">
        {!isDone && (
          <>
            <header>
              <h2>Back to {memory.restaurantOrStore}</h2>
              <p className="text-[var(--text-secondary)]">You remember it for {headingFor(memory).title}.</p>
            </header>
            {isSample && <p className="text-[var(--text-secondary)]">Practice run with a sample order. Nothing is sent to Swiggy, and the times are made up.</p>}
            {!restaurant && <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
              <label className="fields !gap-0">
                <span>Which city?</span>
                <select value={CITIES[city] ? city : ''} onChange={event => findInCity(event.target.value)} disabled={isBooking}>
                  <option value="" disabled>Choose a city</option>
                  {Object.keys(CITIES).map(name => <option key={name}>{name}</option>)}
                </select>
              </label>
              <button onClick={findNearMe} disabled={isBooking || locating === 'busy'} className="link">{locating === 'busy' ? 'Finding you…' : 'Use my location'}</button>
              {CITIES[city] && !restaurants && !busy && <button onClick={() => findInCity(city)} className={ACTION}>Find a table</button>}
            </div>}
            {locating === 'failed' && <p role="alert">Your browser didn't share a location. Choose a city instead.</p>}
          </>
        )}

        {busy === 'finding' && !restaurant && <p role="status" className="animate-pulse">Looking for {memory.restaurantOrStore}…</p>}

        {restaurants?.length === 0 && <p>{memory.restaurantOrStore} doesn't take bookings on Dineout {CITIES[city] ? `in ${city}` : 'near you'}.</p>}

        {restaurants && restaurants.length > 1 && !restaurant && (
          <section>
            <h3 className="mb-3">Which one?</h3>
            {restaurants.map(option => (
              <button key={option.id} onClick={() => void showTimes(option)} className="address">
                <span className="block font-semibold">{option.name}</span>
                <span className="block text-[var(--text-secondary)]">{[option.area, option.distance, option.costForTwo].filter(Boolean).join(', ')}</span>
              </button>
            ))}
            <PoweredBy server="dineout" />
          </section>
        )}

        {restaurant && (
          <section className="space-y-5">
            <div className="flex flex-wrap justify-between gap-x-4">
              <div>
                <h3>{restaurant.name}</h3>
                <p className="text-[var(--text-secondary)]">{[restaurant.area, restaurant.rating && `rated ${restaurant.rating}`, restaurant.costForTwo].filter(Boolean).join(', ')}</p>
                {!isDone && !busy && <button onClick={() => { setRestaurant(null); setRestaurants(null); setNotice(''); }} className="link">Look somewhere else</button>}
              </div>
              <PoweredBy server="dineout" />
            </div>

            {notice && <p role="alert" className="font-semibold">{notice}</p>}
            {busy === 'times' && <p role="status" className="animate-pulse">Looking for free tables…</p>}

            {tables && !isDone && !isBooking && (tables.times.length === 0 ? (
              <p>{tables.hasPaid ? 'The tables left here must be paid for first. Book those in the Swiggy app.' : 'No tables are open in the next seven days.'}</p>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <span>{guests === 1 ? '1 person' : `${guests} people`}</span>
                  <span className="flex -mr-3">
                    <button onClick={() => setGuests(guests - 1)} disabled={guests === 1} aria-label="One person less" className="p-3.5 disabled:opacity-30"><Minus className="w-4 h-4" /></button>
                    <button onClick={() => setGuests(guests + 1)} disabled={guests === 20} aria-label="One person more" className="p-3.5 disabled:opacity-30"><Plus className="w-4 h-4" /></button>
                  </span>
                </div>
                <div role="group" aria-label="Day" className="choices">
                  {dates.map(day => (
                    <button key={day} onClick={() => { setDate(day); setTime(null); }} aria-pressed={day === date}>{dayName(day, 'short')}</button>
                  ))}
                </div>
                {[...new Set(shown.map(each => each.meal))].map(meal => (
                  <div key={meal} role="group" aria-label={meal}>
                    <p className="mb-2 text-[var(--text-secondary)]">{meal}</p>
                    <div className="choices">
                      {shown.filter(each => each.meal === meal).map(each => (
                        <button key={each.reservationTime} onClick={() => setTime(each)} aria-pressed={each === time}>{each.label}{each.offer && `, ${each.offer}`}</button>
                      ))}
                    </div>
                  </div>
                ))}
                <div className="order-bottom">
                  <button onClick={book} disabled={!time} className={`${ACTION} w-full`}>
                    {!time ? 'Pick a time' : `${isSample ? 'Practise booking' : 'Book'} ${dayName(time.date, 'short')}, ${time.label}`}
                  </button>
                  <p>{isSample ? 'This is practice, so nothing is booked.' : `A free booking for ${guests}. You pay at the restaurant.`}</p>
                </div>
              </>
            ))}

            {isBooking && <p role="status" className="animate-pulse">{isSample ? 'Practising the booking…' : 'Booking your table…'}</p>}

            {booking && time && (
              <div role="status" className="space-y-2">
                <svg width="54" height="42" viewBox="0 0 54 42" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="tick"><path d="M3 22 19 38 51 4" pathLength="1" /></svg>
                <h2>{isSample ? 'Practice complete' : 'Your table is booked'}</h2>
                <p>{dayName(time.date, 'long')}, {time.label}, for {guests}.</p>
                {isSample ? <p>No real table was booked.</p> : (
                  <>
                    <p>{[booking.address, `Booking ${booking.orderId}`, booking.status].filter(Boolean).join(', ')}</p>
                    <p>To cancel, use the Swiggy app or call Dineout on <a href="tel:08067466729" className="underline whitespace-nowrap">080-67466729</a>.</p>
                    <button
                      onClick={() => download(new Blob([bookingEvent({ restaurant, time, guests }, booking)], { type: 'text/calendar' }), 'remnant-table.ics')}
                      className="link"
                    >
                      Add to calendar
                    </button>
                  </>
                )}
              </div>
            )}

            {unclear !== null && (
              <div role="alert" className="space-y-2">
                <h3>We can't tell whether the table was booked</h3>
                {unclear && <p>Swiggy said: {unclear}</p>}
                <p>Check your Dineout bookings in the Swiggy app before you try again, so you don't book twice.</p>
              </div>
            )}
          </section>
        )}

        {isWaiting && <p role="status" className="text-center">Swiggy is busy. Trying again in a moment.</p>}

        {failure === 'signed_out' && (
          <div role="alert" className="space-y-3">
            <p>Your Swiggy login has expired. Your saved memories are still here.</p>
            <a href="/api/auth/login" className={ACTION}>Log in with Swiggy</a>
          </div>
        )}
        {(failure === 'unavailable' || failure === 'busy') && (
          <div role="alert" className="space-y-3">
            <p>{failure === 'busy' ? 'Swiggy limits how often you can ask, and you have reached it.' : "Swiggy didn't answer."} Nothing was booked.{failure === 'busy' && ' Wait a minute, then try again.'}</p>
            <button onClick={() => retry.current()} className={ACTION}>Try again</button>
          </div>
        )}
      </div>
    </div>
  );
};
