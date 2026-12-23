import React from 'react';
import type { OrderMemory } from '../types/memory';
import { downloadReminder, repeatsOnDate, type Upcoming } from '../utils/occasions';
import { MemoryPicture } from './MemoryPrint';

interface NextOccasionProps {
  upcoming: Upcoming;
  /** Only a saved memory will still be here when the reminder goes off. */
  canRemind: boolean;
  onRelive: (memory: OrderMemory) => void;
}

const howSoon = (days: number) => (days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`);

export const NextOccasion: React.FC<NextOccasionProps> = ({ upcoming: { memory, date, daysAway }, canRemind, onRelive }) => (
  <section aria-label="Coming up" className="grid sm:grid-cols-2 gap-6 sm:gap-10 items-center max-w-4xl mx-auto">
    <div className="print -rotate-1"><MemoryPicture memory={memory} className="h-56" /></div>
    <div className="space-y-4">
      <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
        {repeatsOnDate(memory)
          ? `${memory.festivalOrEvent} is ${howSoon(daysAway)}`
          : `${date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })} is ${howSoon(daysAway)}. Remember ${memory.festivalOrEvent}?`}
      </h2>
      <p>Last time you had {memory.items.map(item => item.name).join(', ')} from {memory.restaurantOrStore}.</p>
      <div className="flex flex-wrap gap-3">
        <button onClick={() => onRelive(memory)} className="px-5 py-3 rounded-lg bg-[var(--accent-color)] hover:bg-[var(--accent-hover)] text-white font-bold">Have it again</button>
        {canRemind && (
          <button onClick={() => downloadReminder(memory)} className="px-5 py-3 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface)] hover:border-[var(--accent-color)]">
            Add a calendar reminder
          </button>
        )}
      </div>
    </div>
  </section>
);
