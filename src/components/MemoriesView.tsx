import React, { useState } from 'react';
import type { OrderMemory } from '../types/memory';
import { isLateNight, isMorning, orderDay } from '../ai/semanticSearch';
import { TimelineGenerator } from '../ai/timelineGenerator';
import { MemoryRow } from './MemoryRow';

interface MemoriesViewProps {
  memories: OrderMemory[];
  keptCount: number;
  onShow: (memory: OrderMemory) => void;
  onRelive: (memory: OrderMemory) => void;
  onForgetAll: () => Promise<boolean>;
  /** Left out for the samples, which are never kept. */
  onBackup?: () => void;
  /** Adds the memories in a backup file. Returns how many were new, or null if they couldn't be added. */
  onRestore?: (file: File) => Promise<number | null>;
}

const COLLECTIONS: { name: string; includes: (memory: OrderMemory) => boolean }[] = [
  { name: 'Late nights', includes: isLateNight },
  { name: 'Mornings', includes: isMorning },
  { name: 'Weekends', includes: memory => [0, 6].includes(orderDay(memory)?.getDay() ?? -1) },
  { name: 'Groceries', includes: memory => memory.category === 'Instamart' },
  { name: 'Birthdays', includes: memory => /birthday/i.test(`${memory.title} ${memory.festivalOrEvent ?? ''}`) },
  { name: 'Rainy days', includes: memory => /rain|monsoon/i.test(memory.weather) },
];

/** Every memory by month, and the way to delete the saved ones. */
export const MemoriesView: React.FC<MemoriesViewProps> = ({ memories, keptCount, onShow, onRelive, onForgetAll, onBackup, onRestore }) => {
  const [chosen, setChosen] = useState<string | null>(null);
  const [deleteState, setDeleteState] = useState<'idle' | 'confirm' | 'done' | 'failed'>('idle');
  const [restored, setRestored] = useState<number | null | undefined>();
  const collections = COLLECTIONS.filter(collection => memories.some(collection.includes));
  const active = collections.find(collection => collection.name === chosen);
  const shown = active ? memories.filter(active.includes) : memories;

  return (
    <div className="page">
      <h1>All memories</h1>
      {collections.length > 0 && (
        <div role="group" aria-label="Show only" className="choices">
          {collections.map(({ name }) => (
            <button key={name} onClick={() => setChosen(name === chosen ? null : name)} aria-pressed={name === chosen}>{name}</button>
          ))}
        </div>
      )}

      {TimelineGenerator.generateTimeline(shown).map(group => (
        <section key={`${group.year}-${group.month}`}>
          <h2>{group.month} {group.year}</h2>
          <ul>{group.memories.map(memory => <MemoryRow key={memory.id} memory={memory} onShow={onShow} onRelive={onRelive} />)}</ul>
        </section>
      ))}

      <section className="space-y-3">
        <h2>Saved in this browser</h2>
        <p>
          {keptCount === 0 ? 'Nothing is saved yet.' : `${keptCount} saved.`} Saved memories stay only in this browser, so other devices don't show them, and
          clearing the browser's data removes them. Deleting them here doesn't change your Swiggy account.
        </p>
        {onRestore && (
          <div className="flex flex-wrap items-center gap-x-6">
            {keptCount > 0 && <button onClick={onBackup} className="link">Download a backup</button>}
            <label className="link cursor-pointer focus-within:outline-2">
              Bring back a backup
              <input
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={async event => {
                  const [file] = event.target.files ?? [];
                  event.target.value = '';
                  if (file) setRestored(await onRestore(file));
                }}
              />
            </label>
          </div>
        )}
        {restored !== undefined && (restored === null
          ? <p role="alert" className="text-[var(--problem)]">That file couldn't be used. Choose one you downloaded from Remnant.</p>
          : <p role="status">{restored === 0 ? 'Everything in that backup is already here.' : `${restored} brought back.`}</p>)}
        {deleteState === 'confirm' ? (
          <div className="flex flex-wrap items-center gap-4">
            <span>Delete every saved memory, note and photo? This can't be undone.</span>
            <button onClick={async () => setDeleteState(await onForgetAll() ? 'done' : 'failed')} className="btn-danger">Delete everything</button>
            <button onClick={() => setDeleteState('idle')} className="link">Keep them</button>
          </div>
        ) : keptCount > 0 && <button onClick={() => setDeleteState('confirm')} className="link">Delete all saved memories</button>}
        {deleteState === 'done' && <p role="status">All saved memories were deleted.</p>}
        {deleteState === 'failed' && <p role="alert" className="text-[var(--problem)]">They couldn't be deleted. Please try again.</p>}
      </section>
    </div>
  );
};
