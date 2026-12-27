import React, { useState } from 'react';
import type { OrderMemory } from '../types/memory';
import { dayIn, monthName, shapeOf } from '../utils/calendar';
import { longDate } from '../utils/dates';
import { rupees } from '../utils/money';

/** What was spent in each month of a year, or on each day when it was all in one month. */
export const SpendingChart: React.FC<{ year: string; memories: OrderMemory[] }> = ({ year, memories }) => {
  const months = [...new Set(memories.map(memory => memory.date.slice(0, 7)))].sort();
  const isByDay = months.length === 1;
  const keys = isByDay
    ? Array.from({ length: shapeOf(months[0]).days }, (_, i) => dayIn(months[0], i + 1))
    : Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
  const bars = keys.map(key => {
    const meals = memories.filter(memory => memory.date.startsWith(key));
    return { key, count: meals.length, spent: meals.reduce((sum, memory) => sum + memory.totalAmount, 0) };
  });
  const most = bars.reduce((top, bar) => (bar.spent > top.spent ? bar : top));
  const [chosen, setChosen] = useState(most.key);
  const shown = bars.find(bar => bar.key === chosen) ?? most;
  const nameOf = (key: string) => (isByDay ? longDate(key) : monthName(key));

  return (
    <section>
      <h2>{isByDay ? `Spent each day in ${monthName(months[0]).split(' ')[0]}` : 'Spent each month'}</h2>
      <p aria-live="polite"><b className="font-semibold">{rupees(shown.spent)}</b> <span className="text-[var(--text-secondary)]">on {shown.count === 1 ? '1 meal' : `${shown.count} meals`} {isByDay ? 'on' : 'in'} {nameOf(shown.key)}</span></p>
      <div className={`bars ${isByDay ? 'is-by-day' : ''}`}>
        {bars.map(({ key, spent, count }, i) => (
          <button
            key={key}
            disabled={count === 0}
            onClick={() => setChosen(key)}
            onPointerEnter={event => { if (event.pointerType === 'mouse' && count) setChosen(key); }}
            aria-pressed={key === shown.key}
            aria-label={`${nameOf(key)}, ${rupees(spent)}`}
          >
            <span className="bars-track"><span style={{ height: `${(spent / most.spent) * 100}%` }} /></span>
            <span aria-hidden="true" className="bars-name">{isByDay ? (i % 5 === 0 ? i + 1 : '') : monthName(key, true)[0]}</span>
          </button>
        ))}
      </div>
    </section>
  );
};
