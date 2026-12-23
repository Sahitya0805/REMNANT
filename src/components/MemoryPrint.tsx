import React from 'react';
import type { OrderMemory } from '../types/memory';

const PAPER_COLOURS = ['#29507a', '#a8481f', '#2f6350', '#6a3d7a', '#7a5a0c', '#1f5f6b'];

const colourFor = (id: string) => PAPER_COLOURS[[...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % PAPER_COLOURS.length];

/** 2025-11-14 becomes 14 11 '25, the way film cameras stamped it. */
const toStamp = (date: string) => {
  const [, year, month, day] = date.match(/^(\d{4})-(\d{2})-(\d{2})$/) ?? [];
  return year ? `${day} ${month} '${year.slice(2)}` : '';
};

/** The picture half of a print: the user's photo, or the name of the memory on coloured paper, with a date stamp. */
export const MemoryPicture: React.FC<{ memory: OrderMemory; className?: string; showTitle?: boolean }> = ({ memory, className = '', showTitle = true }) => (
  <div className={`relative overflow-hidden ${className}`} style={{ backgroundColor: colourFor(memory.id) }}>
    {memory.photo
      ? <img src={memory.photo} alt="" className="absolute inset-0 w-full h-full object-cover" />
      : showTitle && <p className="absolute inset-x-4 top-4 text-white text-2xl font-extrabold leading-[1.05] tracking-tight line-clamp-4">{memory.title}</p>}
    <span aria-hidden="true" className="date-stamp absolute right-3 bottom-2">{toStamp(memory.date)}</span>
  </div>
);

interface MemoryPrintProps {
  memory: OrderMemory;
  onOpen: (memory: OrderMemory) => void;
  onRelive: (memory: OrderMemory) => void;
}

/** One order, shown as a dated photo print. */
export const MemoryPrint: React.FC<MemoryPrintProps> = ({ memory, onOpen, onRelive }) => (
  <article className="print flex flex-col">
    <button onClick={() => onOpen(memory)} aria-label={`Open ${memory.title}`} className="flex flex-col justify-start w-full text-left flex-1">
      <MemoryPicture memory={memory} className="h-48" />
      <span className="block pt-3 px-1 space-y-1">
        {memory.photo && <span className="block text-lg font-extrabold leading-tight">{memory.title}</span>}
        <span className="block line-clamp-2">"{memory.notes || memory.storyNarrative}"</span>
        <span className="block text-sm text-[var(--text-secondary)]">
          {[memory.festivalOrEvent, memory.restaurantOrStore].filter(Boolean).join(', ')}
        </span>
      </span>
    </button>
    {memory.category !== 'Dineout' && (
      <button onClick={() => onRelive(memory)} className="mt-3 w-full py-2.5 rounded-lg border border-[var(--accent-color)] text-[var(--accent-color)] font-bold hover:bg-[var(--accent-color)] hover:text-white">
        Have it again
      </button>
    )}
  </article>
);
