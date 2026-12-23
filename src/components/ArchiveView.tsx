import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { OrderMemory } from '../types/memory';
import { nextOccasion } from '../utils/occasions';
import { MemoryPrint } from './MemoryPrint';
import { NextOccasion } from './NextOccasion';
import { VoiceButton } from './VoiceButton';

interface ArchiveViewProps {
  memories: OrderMemory[];
  keptIds: Set<string>;
  isSample: boolean;
  onSelectMemory: (memory: OrderMemory) => void;
  onRelive: (memory: OrderMemory) => void;
  onAsk: (query: string) => void;
}

export const ArchiveView: React.FC<ArchiveViewProps> = ({ memories, keptIds, isSample, onSelectMemory, onRelive, onAsk }) => {
  const [query, setQuery] = useState('');
  const upcoming = nextOccasion(memories);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-10">
      <form
        onSubmit={event => { event.preventDefault(); if (query.trim()) onAsk(query); }}
        className="max-w-2xl mx-auto space-y-3"
      >
        <label htmlFor="ask" className="block text-3xl sm:text-4xl font-extrabold tracking-tight text-center">What do you want to have again?</label>
        <div className="relative flex items-center gap-1 rounded-xl bg-[var(--bg-surface)] border-2 border-[var(--border-color)] focus-within:border-[var(--accent-color)] pl-4 pr-2 py-1.5">
          <input
            id="ask"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Mom's birthday cake, but veg"
            className="flex-1 min-w-0 bg-transparent text-lg py-2 outline-none placeholder-[var(--text-secondary)]"
          />
          <VoiceButton onHeard={onAsk} />
          <button type="submit" aria-label="Ask" className="p-2 rounded-lg bg-[var(--accent-color)] text-white"><ArrowRight className="w-5 h-5" /></button>
        </div>
      </form>

      {upcoming && (
        <NextOccasion upcoming={upcoming} canRemind={!isSample && keptIds.has(upcoming.memory.id)} onRelive={onRelive} />
      )}

      {memories.length === 0 ? (
        <p className="text-center py-12">No orders yet. Order something on Swiggy, then come back to save it as a memory.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
          {memories.map(memory => <MemoryPrint key={memory.id} memory={memory} onOpen={onSelectMemory} onRelive={onRelive} />)}
        </div>
      )}
    </div>
  );
};
