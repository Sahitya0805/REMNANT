import React from 'react';
import type { OrderMemory } from '../types/memory';
import { isLateNight, isMorning, orderDay } from '../ai/semanticSearch';
import { MemoryCard } from './MemoryCard';
import { User, ShoppingBag, ShieldCheck } from 'lucide-react';

interface ProfileViewProps {
  isLive: boolean;
  keptCount: number;
  onForgetAll: () => Promise<boolean>;
  memories: OrderMemory[];
  onSelectMemory: (mem: OrderMemory) => void;
  onRelive: (mem: OrderMemory) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  isLive,
  keptCount,
  onForgetAll,
  memories,
  onSelectMemory,
  onRelive
}) => {
  const collections = [
    { name: 'Late Nights', icon: '🌙', includes: isLateNight },
    { name: 'Mornings', icon: '☀️', includes: isMorning },
    { name: 'Weekends', icon: '🛋️', includes: (m: OrderMemory) => [0, 6].includes(orderDay(m)?.getDay() ?? -1) },
    { name: 'Groceries', icon: '🛒', includes: (m: OrderMemory) => m.category === 'Instamart' },
    { name: 'Birthdays', icon: '🎂', includes: (m: OrderMemory) => /birthday/i.test(`${m.title} ${m.festivalOrEvent ?? ''}`) },
    { name: 'Rainy Days', icon: '🌧️', includes: (m: OrderMemory) => /rain|monsoon/i.test(m.weather) },
  ].filter(collection => memories.some(collection.includes));

  const [deleteState, setDeleteState] = React.useState<'idle' | 'confirm' | 'done' | 'failed'>('idle');
  const [activeCluster, setActiveCluster] = React.useState<string | null>(null);

  const activeCollection = collections.find(collection => collection.name === activeCluster);
  const filteredMemories = activeCollection ? memories.filter(activeCollection.includes) : memories;

  return (
    <div className="max-w-7xl mx-auto px-6 lg:px-12 py-12 space-y-10 font-sans">
      
      {/* Identity Card */}
      <div className="editorial-card p-8 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-[var(--accent-color)]/10 border border-[var(--accent-color)]/30 flex items-center justify-center text-[var(--accent-text)]">
            <User className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-extrabold text-[var(--text-primary)]">Your archive</h2>
              {isLive && (
                <span className="text-base font-mono-meta px-3 py-1 rounded-full bg-[var(--accent-color)]/10 text-[var(--accent-text)] border border-[var(--accent-color)]/30 flex items-center gap-1 font-bold">
                  <ShieldCheck className="w-3.5 h-3.5" /> Connected
                </span>
              )}
            </div>
            <p className="text-base font-mono-meta text-[var(--text-secondary)]">{isLive ? 'Connected to your Swiggy account' : 'Showing sample orders'}</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="p-4 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-2xl text-center min-w-[100px]">
            <div className="text-base font-mono-meta text-[var(--text-secondary)]">Memories</div>
            <div className="text-2xl font-extrabold text-[var(--accent-text)]">{memories.length}</div>
          </div>
          <div className="p-4 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-2xl text-center min-w-[100px]">
            <div className="text-base font-mono-meta text-[var(--text-secondary)]">Swiggy</div>
            <div className={`text-base font-mono-meta font-bold ${isLive ? 'text-emerald-600' : 'text-[var(--text-secondary)]'} flex items-center justify-center gap-1 mt-1`}>
              <ShoppingBag className="w-3.5 h-3.5" /> {isLive ? 'Connected' : 'Sample'}
            </div>
          </div>
        </div>
      </div>

      {/* Memory Collections */}
      <div className="space-y-4">
        <div className="flex items-center justify-between text-base font-mono-meta text-[var(--text-secondary)] border-b border-[var(--border-color)] pb-3">
          <h3 className="font-bold text-[var(--text-primary)] text-base font-sans">Collections</h3>
          <span>From your orders</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
          {collections.map((c, idx) => {
            const isSelected = activeCluster === c.name;
            return (
              <button
                key={idx}
                onClick={() => setActiveCluster(isSelected ? null : c.name)}
                className={`p-5 rounded-2xl border text-center space-y-2 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--accent-color)] text-[var(--on-accent)] border-[var(--accent-color)] font-extrabold shadow-sm'
                    : 'bg-[var(--bg-card)] text-[var(--text-primary)] border-[var(--border-color)] hover:border-[var(--accent-color)]'
                }`}
              >
                <div className="text-2xl">{c.icon}</div>
                <div className="text-base font-bold font-mono-meta">{c.name}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filtered Remnants Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between text-base font-mono-meta text-[var(--text-secondary)] border-b border-[var(--border-color)] pb-3">
          <h4 className="font-bold text-[var(--text-primary)] text-base font-sans flex items-center gap-2">
            <span>All orders</span>
            {activeCollection && (
              <span className="text-base px-3 py-0.5 rounded-full bg-[var(--accent-color)]/10 text-[var(--accent-text)] border border-[var(--accent-color)]/30 font-bold">
                {activeCollection.name}
              </span>
            )}
          </h4>
          <span>{filteredMemories.length}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredMemories.map(mem => <MemoryCard key={mem.id} memory={mem} onOpen={onSelectMemory} onRelive={onRelive} />)}
        </div>
      </div>

      <div className="editorial-card p-6 space-y-3">
        <h3 className="font-bold text-[var(--text-primary)] text-base">Your saved memories</h3>
        <p className="text-base text-[var(--text-secondary)] leading-relaxed">
          {keptCount} saved. They are kept only in this browser, so they don't appear on your other devices,
          and clearing the browser's data removes them. Deleting them here doesn't change your Swiggy account.
        </p>
        {deleteState === 'confirm' ? (
          <div className="flex flex-wrap items-center gap-3 text-base">
            <span className="text-[var(--text-primary)]">Delete every saved memory, note and photo? This can't be undone.</span>
            <button
              onClick={async () => setDeleteState(await onForgetAll() ? 'done' : 'failed')}
              className="px-4 py-2.5 rounded-xl bg-red-600 text-white font-bold"
            >
              Delete everything
            </button>
            <button onClick={() => setDeleteState('idle')} className="px-3 py-2.5 text-[var(--text-secondary)] underline">Keep them</button>
          </div>
        ) : (
          <button
            onClick={() => setDeleteState('confirm')}
            disabled={keptCount === 0}
            className="px-4 py-2.5 rounded-xl border border-[var(--border-color)] text-base text-[var(--text-primary)] disabled:opacity-50"
          >
            Delete all saved memories
          </button>
        )}
        {deleteState === 'done' && <p role="status" className="text-base text-[var(--text-secondary)]">All saved memories were deleted.</p>}
        {deleteState === 'failed' && <p role="alert" className="text-base text-[var(--problem)]">They couldn't be deleted. Please try again.</p>}
      </div>

    </div>
  );
};
