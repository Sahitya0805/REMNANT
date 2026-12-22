import React from 'react';
import type { OrderMemory } from '../types/memory';
import { isLateNight, isMorning, orderDay } from '../ai/semanticSearch';
import { User, ShoppingBag, RotateCcw, ShieldCheck } from 'lucide-react';

interface ProfileViewProps {
  isLive: boolean;
  keptCount: number;
  onForgetAll: () => Promise<boolean>;
  memories: OrderMemory[];
  onSelectMemory: (mem: OrderMemory) => void;
  onReorder: (mem: OrderMemory) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  isLive,
  keptCount,
  onForgetAll,
  memories,
  onSelectMemory,
  onReorder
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
          <div className="w-16 h-16 rounded-2xl bg-[var(--accent-color)]/10 border border-[var(--accent-color)]/30 flex items-center justify-center text-[var(--accent-color)]">
            <User className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-extrabold text-[var(--text-primary)]">REMNANT ARCHIVE PROFILE</h2>
              {isLive && (
                <span className="text-xs font-mono-meta px-3 py-1 rounded-full bg-[var(--accent-color)]/10 text-[var(--accent-color)] border border-[var(--accent-color)]/30 flex items-center gap-1 font-bold">
                  <ShieldCheck className="w-3.5 h-3.5" /> VERIFIED
                </span>
              )}
            </div>
            <p className="text-xs font-mono-meta text-[var(--text-secondary)]">{isLive ? 'Connected to your Swiggy account' : 'Showing sample orders'}</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="p-4 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-2xl text-center min-w-[100px]">
            <div className="text-xs font-mono-meta text-[var(--text-secondary)]">MEMORIES</div>
            <div className="text-2xl font-extrabold text-[var(--accent-color)]">{memories.length}</div>
          </div>
          <div className="p-4 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-2xl text-center min-w-[100px]">
            <div className="text-xs font-mono-meta text-[var(--text-secondary)]">SWIGGY MCP</div>
            <div className={`text-xs font-mono-meta font-bold ${isLive ? 'text-emerald-600' : 'text-[var(--text-secondary)]'} flex items-center justify-center gap-1 mt-1`}>
              <ShoppingBag className="w-3.5 h-3.5" /> {isLive ? 'ONLINE' : 'SAMPLE'}
            </div>
          </div>
        </div>
      </div>

      {/* Memory Collections */}
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs font-mono-meta text-[var(--text-secondary)] border-b border-[var(--border-color)] pb-3 uppercase tracking-wider">
          <h3 className="font-bold text-[var(--text-primary)] text-base font-sans">MEMORY COLLECTIONS</h3>
          <span>FROM YOUR ORDERS</span>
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
                    ? 'bg-[var(--accent-color)] text-white border-[var(--accent-color)] font-extrabold shadow-sm'
                    : 'bg-[var(--bg-card)] text-[var(--text-primary)] border-[var(--border-color)] hover:border-[var(--accent-color)]'
                }`}
              >
                <div className="text-2xl">{c.icon}</div>
                <div className="text-xs font-bold font-mono-meta">{c.name}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filtered Remnants Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs font-mono-meta text-[var(--text-secondary)] border-b border-[var(--border-color)] pb-3 uppercase tracking-wider">
          <h4 className="font-bold text-[var(--text-primary)] text-base font-sans flex items-center gap-2">
            <span>ARCHIVED ITEMS</span>
            {activeCollection && (
              <span className="text-xs px-3 py-0.5 rounded-full bg-[var(--accent-color)]/10 text-[var(--accent-color)] border border-[var(--accent-color)]/30 font-bold">
                {activeCollection.name}
              </span>
            )}
          </h4>
          <span>({filteredMemories.length} ITEMS)</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredMemories.map((mem) => (
            <div
              key={mem.id}
              onClick={() => onSelectMemory(mem)}
              className="editorial-card p-6 space-y-4 cursor-pointer flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono-meta text-[var(--text-secondary)]">
                  <span>{mem.category}</span>
                  <span className="text-[var(--accent-color)] font-bold">₹{mem.totalAmount}</span>
                </div>
                <h5 className="font-extrabold text-[var(--text-primary)] text-lg leading-snug">{mem.title}</h5>
                <p className="text-xs font-mono-meta text-[var(--text-secondary)]">{mem.restaurantOrStore}</p>
                <p className="text-sm text-[var(--text-secondary)] italic pt-2 leading-relaxed">"{mem.notes || mem.storyNarrative}"</p>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-[var(--border-color)] text-xs font-mono-meta">
                <span className="text-[var(--text-secondary)]">{mem.date.toUpperCase()}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onReorder(mem);
                  }}
                  className="px-3 py-1.5 bg-[var(--accent-color)] hover:bg-[var(--accent-hover)] text-white font-medium rounded-xl text-xs flex items-center gap-1 transition-all"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reorder</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="editorial-card p-6 space-y-3">
        <h3 className="font-bold text-[var(--text-primary)] text-base">Your saved memories</h3>
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
          {keptCount} saved. They are kept only in this browser, so they don't appear on your other devices,
          and clearing the browser's data removes them. Deleting them here doesn't change your Swiggy account.
        </p>
        {deleteState === 'confirm' ? (
          <div className="flex flex-wrap items-center gap-3 text-sm">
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
            className="px-4 py-2.5 rounded-xl border border-[var(--border-color)] text-sm text-[var(--text-primary)] disabled:opacity-50"
          >
            Delete all saved memories
          </button>
        )}
        {deleteState === 'done' && <p role="status" className="text-sm text-[var(--text-secondary)]">All saved memories were deleted.</p>}
        {deleteState === 'failed' && <p role="alert" className="text-sm text-red-500">They couldn't be deleted. Please try again.</p>}
      </div>

    </div>
  );
};
