import React from 'react';
import type { OrderMemory } from '../types/memory';
import { longDate } from '../utils/dates';

interface MemoryCardProps {
  memory: OrderMemory;
  onOpen: (memory: OrderMemory) => void;
  onRelive: (memory: OrderMemory) => void;
}

export const MemoryCard: React.FC<MemoryCardProps> = ({ memory, onOpen, onRelive }) => (
  <article className="editorial-card overflow-hidden flex flex-col">
    <button onClick={() => onOpen(memory)} aria-label={`Open ${memory.title}`} className="flex-1 flex flex-col justify-start text-left w-full">
      {memory.photo && <img src={memory.photo} alt="" className="w-full h-40 object-cover" />}
      <span className="block p-5 space-y-2">
        <span className="block text-xl font-bold leading-tight">{memory.title}</span>
        <span className="block line-clamp-2">{memory.notes || memory.storyNarrative}</span>
        <span className="block text-base text-[var(--text-secondary)]">{memory.restaurantOrStore}, {longDate(memory.date)}</span>
      </span>
    </button>
    {memory.category !== 'Dineout' && (
      <button onClick={() => onRelive(memory)} className="mx-5 mb-5 py-2.5 rounded-xl border border-[var(--accent-text)] text-[var(--accent-text)] font-semibold hover:bg-[var(--accent-color)] hover:border-[var(--accent-color)] hover:text-[var(--on-accent)]">
        Have it again
      </button>
    )}
  </article>
);
