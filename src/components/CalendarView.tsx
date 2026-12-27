import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { OrderMemory } from '../types/memory';
import { dayIn, monthName, monthsOf, shapeOf } from '../utils/calendar';
import { longDate } from '../utils/dates';
import { headingFor } from '../utils/heading';
import { rupees } from '../utils/money';
import { DishPhoto } from './DishPhoto';
import { MemoryRow } from './MemoryRow';

interface CalendarViewProps {
  memories: OrderMemory[];
  onShow: (memory: OrderMemory) => void;
  onRelive: (memory: OrderMemory) => void;
}

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** A month at a time, with the dish that was had on each day. */
export const CalendarView: React.FC<CalendarViewProps> = ({ memories, onShow, onRelive }) => {
  const months = monthsOf(memories);
  const [month, setMonth] = useState(months[months.length - 1]);
  const [chosen, setChosen] = useState<string | null>(null);

  if (!months.length) {
    return (
      <div className="page">
        <h1>Calendar</h1>
        <p className="page-lead">There are no meals to show yet.</p>
      </div>
    );
  }

  const at = Math.max(0, months.indexOf(month));
  const { days, startsAt } = shapeOf(months[at]);
  const inMonth = memories.filter(memory => memory.date.startsWith(months[at]));
  const spent = inMonth.reduce((sum, memory) => sum + memory.totalAmount, 0);
  const listed = chosen ? inMonth.filter(memory => memory.date === chosen) : inMonth;

  const go = (next: number) => {
    setMonth(months[next]);
    setChosen(null);
  };

  return (
    <div className="page">
      <div className="month">
        <div>
          <h1 aria-live="polite">{monthName(months[at])}</h1>
          <p className="text-[var(--text-secondary)]">
            {inMonth.length === 0 ? 'No meals this month' : [inMonth.length === 1 ? '1 meal' : `${inMonth.length} meals`, spent > 0 && rupees(spent)].filter(Boolean).join(', ')}
          </p>
        </div>
        <span className="month-steps">
          <button onClick={() => go(at - 1)} disabled={at === 0} aria-label="The month before"><ChevronLeft /></button>
          <button onClick={() => go(at + 1)} disabled={at === months.length - 1} aria-label="The month after"><ChevronRight /></button>
        </span>
      </div>

      <div key={months[at]} className="days">
        {WEEK.map(day => <span key={day} aria-hidden="true" className="days-name">{day}</span>)}
        {Array.from({ length: days }, (_, i) => {
          const date = dayIn(months[at], i + 1);
          const meals = inMonth.filter(memory => memory.date === date);
          const place = i === 0 ? { gridColumnStart: startsAt + 1 } : undefined;
          return meals.length === 0
            ? <span key={date} className="day" style={place}>{i + 1}</span>
            : (
              <button
                key={date}
                className="day has-meal"
                style={{ ...place, animationDelay: `${i * 14}ms` }}
                aria-pressed={chosen === date}
                aria-label={`${longDate(date)}: ${meals.map(memory => headingFor(memory).title).join(', ')}`}
                onClick={() => setChosen(chosen === date ? null : date)}
              >
                <DishPhoto memory={meals[0]} size={96} />
                <span>{i + 1}</span>
                {meals.length > 1 && <b>{meals.length}</b>}
              </button>
            );
        })}
      </div>

      {listed.length > 0 && (
        <section aria-live="polite">
          <h2>{chosen ? longDate(chosen) : 'This month'}</h2>
          <ul>{listed.map(memory => <MemoryRow key={memory.id} memory={memory} onShow={onShow} onRelive={onRelive} />)}</ul>
        </section>
      )}
    </div>
  );
};
