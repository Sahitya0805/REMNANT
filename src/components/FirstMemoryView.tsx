import React, { useState } from 'react';
import type { OrderMemory } from '../types/memory';
import { longDate, monthYear } from '../utils/dates';
import { MemoryNoteForm } from './MemoryNoteForm';

interface FirstMemoryViewProps {
  orders: OrderMemory[];
  isSample: boolean;
  onSave: (memory: OrderMemory) => Promise<boolean>;
  onSkip: () => void;
}

/** Shown after login until the user has saved something: pick one order, then add a note to it. */
export const FirstMemoryView: React.FC<FirstMemoryViewProps> = ({ orders, isSample, onSave, onSkip }) => {
  const [chosen, setChosen] = useState<OrderMemory | null>(null);

  if (chosen) {
    return (
      <section className="max-w-xl mx-auto px-5 py-10 space-y-6">
        <div className="space-y-1">
          <h2 className="text-3xl font-extrabold text-[var(--text-primary)]">What made it special?</h2>
          <p className="text-base text-[var(--text-secondary)]">{chosen.title}, {chosen.restaurantOrStore}, {longDate(chosen.date)}</p>
        </div>
        <MemoryNoteForm memory={chosen} isSample={isSample} onSave={onSave} onCancel={() => setChosen(null)} />
      </section>
    );
  }

  return (
    <section className="max-w-xl mx-auto px-5 py-10 space-y-6">
      <div className="space-y-1">
        <h2 className="text-3xl font-extrabold text-[var(--text-primary)]">Which meal do you want to remember?</h2>
        <p className="text-base text-[var(--text-secondary)]">Pick one order to save your first memory.</p>
      </div>

      <ul className="space-y-3">
        {orders.map(order => (
          <li key={order.id}>
            <button
              onClick={() => setChosen(order)}
              className="w-full text-left p-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-color)] hover:border-[var(--accent-color)] flex items-center justify-between gap-4"
            >
              <span className="min-w-0">
                <span className="block font-bold text-[var(--text-primary)] truncate">{order.title}</span>
                <span className="block text-base text-[var(--text-secondary)] truncate">{order.restaurantOrStore}</span>
              </span>
              <span className="text-base text-[var(--text-secondary)] whitespace-nowrap">{monthYear(order.date)}</span>
            </button>
          </li>
        ))}
      </ul>

      <button onClick={onSkip} className="w-full py-3 text-base text-[var(--text-secondary)] underline">
        Skip and see all my orders
      </button>
    </section>
  );
};
