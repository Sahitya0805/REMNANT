import React, { useState } from 'react';
import type { OrderMemory } from '../types/memory';
import { NOT_RECORDED } from '../ai/semanticSearch';
import { MemoryPicture } from './MemoryPrint';
import { downloadReminder } from '../utils/occasions';
import { MemoryNoteForm } from './MemoryNoteForm';
import { X, ShoppingBag } from 'lucide-react';

interface MemoryReplayTheaterProps {
  memory: OrderMemory | null;
  isKept: boolean;
  isSample: boolean;
  onSave: (memory: OrderMemory) => Promise<boolean>;
  onForget: (id: string) => Promise<boolean>;
  onClose: () => void;
  onRelive: (mem: OrderMemory) => void;
}

export const MemoryReplayTheater: React.FC<MemoryReplayTheaterProps> = ({
  memory,
  isKept,
  isSample,
  onSave,
  onForget,
  onClose,
  onRelive
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);

  if (!memory) return null;

  const details = [
    ['Occasion', memory.festivalOrEvent],
    ['With', memory.companions.join(', ')],
    ['Weather', memory.weather],
    ['Mood', memory.mood],
    ['Relived', memory.relivedOn?.join(', ')],
  ].filter(([, value]) => value && value !== NOT_RECORDED);

  const handleDelete = async () => {
    if (await onForget(memory.id)) onClose();
    else setDeleteFailed(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 font-sans">
      <div className="editorial-card max-w-3xl w-full max-h-full overflow-y-auto p-5 sm:p-8 space-y-8 relative border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-6 right-6 p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header Metadata */}
        <div className="space-y-2">
          <div className="flex items-center gap-3 text-xs font-mono-meta text-[var(--accent-color)] font-bold">
            <span>{memory.date.toUpperCase()}</span>
            {memory.time && <span>• {memory.time}</span>}
          </div>

          <h2 className="text-3xl font-extrabold tracking-tight font-sans text-[var(--text-primary)]">
            {memory.title}
          </h2>

          <p className="text-sm font-mono-meta text-[var(--text-secondary)] font-medium">
            {[memory.restaurantOrStore, memory.location].filter(part => part !== NOT_RECORDED).join(', ')}
          </p>
        </div>

        {/* Content Layout */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-[var(--border-color)]">
          
          {/* Left: Memory Narrative */}
          <div className="space-y-4">
            <p className="text-base text-[var(--text-primary)] leading-relaxed italic">
              "{memory.notes || memory.storyNarrative}"
            </p>
            {memory.photo && <MemoryPicture memory={memory} className="h-56" showTitle={false} />}

            <div className="space-y-2 font-mono-meta text-xs text-[var(--text-secondary)] pt-2">
              {details.map(([label, value]) => (
                <div key={label} className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[var(--accent-color)]" />
                  <span>{label}: {value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Swiggy Receipt Box */}
          <div className="p-6 rounded-2xl bg-[var(--bg-primary)] border border-[var(--border-color)] space-y-4 font-mono-meta">
            <div className="flex items-center justify-between text-xs text-[var(--accent-color)] font-bold">
              <span>The order</span>
            </div>

            <div className="space-y-2 border-t border-b border-[var(--border-color)] py-3 text-xs text-[var(--text-primary)]">
              {memory.items.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between">
                  <span>{item.quantity}x {item.name}</span>
                  {item.price > 0 && <span className="font-bold">₹{item.price}</span>}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-sm font-bold text-[var(--text-primary)] pt-1">
              <span>Total</span>
              <span className="text-[var(--accent-color)] text-base">₹{memory.totalAmount}</span>
            </div>

            <button
              onClick={() => {
                onRelive(memory);
                onClose();
              }}
              className="w-full py-3 bg-[var(--accent-color)] hover:bg-[var(--accent-hover)] text-white font-medium text-xs font-sans rounded-xl flex items-center justify-center gap-2 transition-all shadow-sm mt-2"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Have it again</span>
            </button>
          </div>

        </div>

        <div className="pt-6 border-t border-[var(--border-color)]">
          {isEditing ? (
            <MemoryNoteForm
              memory={memory}
              isSample={isSample}
              onSave={async (updated) => {
                const saved = await onSave(updated);
                if (saved) setIsEditing(false);
                return saved;
              }}
              onCancel={() => setIsEditing(false)}
            />
          ) : (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <button onClick={() => setIsEditing(true)} className="px-5 py-3 rounded-xl border border-[var(--accent-color)] text-[var(--accent-color)] font-bold">
                {isKept ? 'Edit this memory' : 'Save this memory'}
              </button>
              {isKept && !isSample && memory.festivalOrEvent && memory.category !== 'Dineout' && (
                <button onClick={() => downloadReminder(memory)} className="px-5 py-3 rounded-xl border border-[var(--border-color)]">
                  Remind me next time
                </button>
              )}
              {isKept && !confirmingDelete && (
                <button onClick={() => setConfirmingDelete(true)} className="px-3 py-3 text-[var(--text-secondary)] underline">
                  Delete
                </button>
              )}
              {isKept && confirmingDelete && (
                <>
                  <span className="text-[var(--text-primary)]">Delete your saved copy, note and photo?</span>
                  <button onClick={handleDelete} className="px-4 py-2.5 rounded-xl bg-red-600 text-white font-bold">Delete</button>
                  <button onClick={() => setConfirmingDelete(false)} className="px-3 py-2.5 text-[var(--text-secondary)] underline">Keep it</button>
                </>
              )}
              {deleteFailed && <p role="alert" className="text-red-500">That couldn't be deleted. Please try again.</p>}
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
