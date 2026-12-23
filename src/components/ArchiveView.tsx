import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CalendarPlus } from 'lucide-react';
import type { OrderMemory } from '../types/memory';
import { downloadReminder, nextOccasion, repeatsOnDate, type Upcoming } from '../utils/occasions';
import { longDate, monthYear } from '../utils/dates';
import { VoiceButton } from './VoiceButton';

interface ArchiveViewProps {
  memories: OrderMemory[];
  current: OrderMemory;
  keptIds: Set<string>;
  isSample: boolean;
  /** Another screen is on top, so arrow keys belong to it. */
  isCovered: boolean;
  onShow: (memory: OrderMemory) => void;
  onOpen: (memory: OrderMemory) => void;
  onRelive: (memory: OrderMemory) => void;
  onAsk: (query: string) => void;
}

const howSoon = (days: number) => (days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`);

const yearsSince = ({ memory, date }: Upcoming) => {
  const years = date.getFullYear() - Number(memory.date.slice(0, 4));
  return years === 1 ? 'a year' : `${years} years`;
};

/** Home: one memory at a time, with its dish behind it, and all the others along the bottom. */
export const ArchiveView: React.FC<ArchiveViewProps> = ({ memories, current, keptIds, isSample, isCovered, onShow, onOpen, onRelive, onAsk }) => {
  const [query, setQuery] = useState('');
  const swipeFrom = useRef<number | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const upcoming = nextOccasion(memories);
  const index = memories.indexOf(current);

  const move = (by: number) => onShow(memories[(index + by + memories.length) % memories.length]);

  useEffect(() => {
    if (isCovered) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).closest('input, textarea, select')) return;
      if (event.key === 'ArrowRight') move(1);
      if (event.key === 'ArrowLeft') move(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    const active = list.current?.querySelector<HTMLElement>('[aria-current="true"]');
    if (active && list.current) list.current.scrollTo({ left: active.offsetLeft - list.current.offsetWidth / 2 + active.offsetWidth / 2, behavior: 'smooth' });
  }, [current.id]);

  return (
    <div className="home">
      <section
        className="home-swipe"
        onTouchStart={event => { swipeFrom.current = event.touches[0].clientX; }}
        onTouchEnd={event => {
          const by = event.changedTouches[0].clientX - (swipeFrom.current ?? event.changedTouches[0].clientX);
          if (Math.abs(by) > 60 && memories.length > 1) move(by < 0 ? 1 : -1);
        }}
      >
        <div className="home-memory" aria-live="polite">
          {upcoming && (
            <div className="home-upcoming">
              <button onClick={() => onShow(upcoming.memory)}>
                {repeatsOnDate(upcoming.memory)
                  ? `${upcoming.memory.festivalOrEvent} is ${howSoon(upcoming.daysAway)}`
                  : `It's ${yearsSince(upcoming)} since ${upcoming.memory.festivalOrEvent} ${howSoon(upcoming.daysAway)}`}
              </button>
              {!isSample && keptIds.has(upcoming.memory.id) && (
                <button onClick={() => downloadReminder(upcoming.memory)} aria-label="Add a calendar reminder" title="Add a calendar reminder"><CalendarPlus className="w-5 h-5" /></button>
              )}
            </div>
          )}
          <h1 className={current.title.length > 32 ? 'is-long' : undefined}>{current.title}</h1>
          <div className="home-note">
            {current.photo && <img src={current.photo} alt="Your photo of this memory" />}
            <div>
              <p>{current.notes || current.storyNarrative}</p>
              <p className="text-[var(--text-secondary)]">{current.restaurantOrStore}, {longDate(current.date)}</p>
            </div>
          </div>
          <div className="home-actions">
            {current.category !== 'Dineout' && <button onClick={() => onRelive(current)} className="btn">Have it again</button>}
            <button onClick={() => onOpen(current)} className="btn-quiet">{keptIds.has(current.id) ? 'See the memory' : 'Save this memory'}</button>
          </div>
        </div>
      </section>

      <div className="home-dock">
        <div ref={list} className="home-list" role="group" aria-label="Your memories">
          {memories.map(memory => (
            <button key={memory.id} onClick={() => onShow(memory)} aria-current={memory === current}>
              <b>{memory.festivalOrEvent || memory.restaurantOrStore}</b>
              {monthYear(memory.date)}
            </button>
          ))}
        </div>
        <form
          className="ask"
          onSubmit={event => { event.preventDefault(); if (query.trim()) onAsk(query); }}
        >
          <input value={query} onChange={event => setQuery(event.target.value)} aria-label="Ask for a memory" placeholder="Mom's birthday cake, but veg" />
          <VoiceButton onHeard={onAsk} />
          <button type="submit" aria-label="Ask" className="ask-go"><ArrowRight className="w-5 h-5" /></button>
        </form>
      </div>
    </div>
  );
};
