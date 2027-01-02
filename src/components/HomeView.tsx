import React, { useEffect } from 'react';
import { CalendarPlus } from 'lucide-react';
import { dishFor } from '../stage/dishFor';
import type { OrderMemory } from '../types/memory';
import { photosOf } from '../utils/photo';
import { BlowButton } from './BlowButton';
import { headingFor } from '../utils/heading';
import { dayAndTime, howLongAgo, timesHad, timesInWords } from '../utils/recall';
import { downloadReminder, nextOccasion, repeatsOnDate, type Upcoming } from '../utils/occasions';

/** Past this many letters a title is set smaller. */
const LONG_TITLE = 36;

interface HomeViewProps {
  memories: OrderMemory[];
  current: OrderMemory;
  keptIds: Set<string>;
  isSample: boolean;
  /** Another screen is on top, so arrow keys belong to it. */
  isCovered: boolean;
  onShow: (memory: OrderMemory) => void;
  onOpen: (memory: OrderMemory) => void;
  /** Orders it again, or books the table again. */
  onRelive: (memory: OrderMemory) => void;
  onBlow: () => void;
}

/** How far each letter flies while the next dish comes in. The same letter always goes the same way. */
const scatter = (letter: number): React.CSSProperties => ({
  '--dx': `${Math.round(Math.sin(letter * 12.9) * 150)}px`,
  '--dy': `${Math.round(Math.cos(letter * 78.2) * 110 - 50)}px`,
  '--turn': `${Math.round(Math.sin(letter * 37.7) * 140)}deg`,
} as React.CSSProperties);

const howSoon = (days: number) => (days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`);

const yearsSince = ({ memory, date }: Upcoming) => {
  const years = date.getFullYear() - Number(memory.date.slice(0, 4));
  return years === 1 ? 'A year' : `${years} years`;
};

/** Home: the words in the corners. The dish between them is drawn by DishStage. */
export const HomeView: React.FC<HomeViewProps> = ({ memories, current, keptIds, isSample, isCovered, onShow, onOpen, onRelive, onBlow }) => {
  const index = memories.indexOf(current);
  const { title, line } = headingFor(current);
  const times = timesHad(memories, current);
  const upcoming = nextOccasion(memories);
  const isNext = upcoming?.memory === current;

  useEffect(() => {
    if (isCovered) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).closest('input, textarea, select')) return;
      const next = memories[index + (event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : NaN)];
      if (next) onShow(next);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="home">
      <div className="home-words" aria-live="polite">
        {upcoming && isNext && (
          <p className="home-soon">
            {repeatsOnDate(current) ? `Coming up ${howSoon(upcoming.daysAway)}` : `${yearsSince(upcoming)} since this ${howSoon(upcoming.daysAway)}`}
            {!isSample && keptIds.has(current.id) && (
              <button onClick={() => downloadReminder(current)} aria-label="Add a calendar reminder" title="Add a calendar reminder"><CalendarPlus className="w-5 h-5" /></button>
            )}
          </p>
        )}
        <h1 key={current.id} aria-label={title} className={title.length > LONG_TITLE ? 'is-long' : undefined}>
          {title.split(' ').map((word, w, words) => (
            <React.Fragment key={w}>
              <span aria-hidden="true" className="word">
                {[...word].map((letter, l) => (
                  <span key={l} style={{ ...scatter(w * 7 + l), animationDelay: `${(words.slice(0, w).join(' ').length + l) * 28}ms` }}>{letter}</span>
                ))}
              </span>{' '}
            </React.Fragment>
          ))}
        </h1>
        <p>{line}</p>
        <p className="home-recall">
          {current.notes ? `“${current.notes}”` : [howLongAgo(current), times > 1 ? `had it ${timesInWords(times)}` : dayAndTime(current)].filter(Boolean).join(', ')}
        </p>
        <div className="home-links">
          <button onClick={() => onOpen(current)} className="link">{keptIds.has(current.id) ? 'See the memory' : 'Save this memory'}</button>
          {!photosOf(current).photo && dishFor(current) === 'cake' && <BlowButton key={current.id} onBlow={onBlow} />}
        </div>
      </div>
      <button onClick={() => onRelive(current)} className="line-action">{current.category === 'Dineout' ? 'Book again' : 'Order again'}</button>
      <nav aria-label="Move between memories" className="sr-only">
        <button onClick={() => onShow(memories[index - 1])} disabled={index === 0}>Previous memory</button>
        <button onClick={() => onShow(memories[index + 1])} disabled={index === memories.length - 1}>Next memory</button>
      </nav>
    </div>
  );
};
