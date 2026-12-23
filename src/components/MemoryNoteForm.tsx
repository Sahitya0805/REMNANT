import React, { useState } from 'react';
import type { OrderMemory } from '../types/memory';
import { shrinkPhoto } from '../utils/photo';
import { SavedOrders } from '../utils/savedOrders';

interface MemoryNoteFormProps {
  memory: OrderMemory;
  /** Sample orders can be tried out, but are never stored. */
  isSample: boolean;
  /** Resolves to false if the memory couldn't be stored. */
  onSave: (memory: OrderMemory) => Promise<boolean>;
  onCancel: () => void;
}

const FIELD = 'w-full bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl px-3 py-2.5 text-base text-[var(--text-primary)] placeholder-[var(--text-secondary)] outline-none focus:border-[var(--accent-color)]';
const LABEL = 'block text-base font-medium text-[var(--text-primary)] mb-1';

export const MemoryNoteForm: React.FC<MemoryNoteFormProps> = ({ memory, isSample, onSave, onCancel }) => {
  const [occasion, setOccasion] = useState(memory.festivalOrEvent ?? '');
  const [people, setPeople] = useState(memory.companions.join(', '));
  const [note, setNote] = useState(memory.notes ?? '');
  const [photo, setPhoto] = useState(memory.photo);
  const [needsConsent] = useState(() => !isSample && !SavedOrders.hasConsent());
  const [agreed, setAgreed] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const handlePhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      setPhoto(await shrinkPhoto(file));
      setProblem(null);
    } catch {
      setProblem("That photo couldn't be opened. Try a JPG or PNG.");
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setProblem(null);
    const saved = await onSave({
      ...memory,
      festivalOrEvent: occasion.trim() || undefined,
      companions: people.split(',').map(name => name.trim()).filter(Boolean),
      notes: note.trim() || undefined,
      photo,
    });
    if (saved) {
      if (needsConsent) SavedOrders.recordConsent();
    } else {
      setProblem("This browser couldn't save the memory. Private windows and full storage can cause this.");
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-left">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="note-occasion" className={LABEL}>Occasion</label>
          <input id="note-occasion" value={occasion} onChange={e => setOccasion(e.target.value)} maxLength={80} placeholder="Mom's birthday" className={FIELD} />
        </div>
        <div>
          <label htmlFor="note-people" className={LABEL}>Who was with you?</label>
          <input id="note-people" value={people} onChange={e => setPeople(e.target.value)} maxLength={120} placeholder="Mom, Dad" className={FIELD} />
        </div>
      </div>

      <div>
        <label htmlFor="note-text" className={LABEL}>What do you want to remember?</label>
        <textarea id="note-text" value={note} onChange={e => setNote(e.target.value)} maxLength={1000} rows={3} className={FIELD} />
      </div>

      <div className="flex items-center gap-4">
        {photo && <img src={photo} alt="Chosen for this memory" className="w-20 h-20 rounded-xl object-cover" />}
        <label className="cursor-pointer text-base px-4 py-2.5 rounded-xl border border-[var(--border-color)] text-[var(--text-primary)] hover:border-[var(--accent-color)] focus-within:border-[var(--accent-color)]">
          {photo ? 'Change photo' : 'Add a photo'}
          <input type="file" accept="image/*" onChange={handlePhoto} className="sr-only" />
        </label>
        {photo && (
          <button type="button" onClick={() => setPhoto(undefined)} className="text-base text-[var(--text-secondary)] underline">
            Remove photo
          </button>
        )}
      </div>

      {isSample && <p className="text-base text-[var(--text-secondary)]">This is a sample order, so it disappears when you close the page.</p>}

      {needsConsent && (
        <label className="flex items-start gap-3 text-base text-[var(--text-secondary)] leading-relaxed">
          <input type="checkbox" required checked={agreed} onChange={e => setAgreed(e.target.checked)} className="mt-1 w-4 h-4 accent-[var(--accent-color)]" />
          <span>
            Keep the Swiggy orders I save, with my notes and photos, in this browser until I delete them.
            Anyone who uses this browser and opens REMNANT may see them.
          </span>
        </label>
      )}

      {problem && <p role="alert" className="text-base text-[var(--problem)]">{problem}</p>}

      <div className="flex gap-3">
        <button type="submit" disabled={isSaving} className="flex-1 py-3 bg-[var(--accent-color)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-bold text-base rounded-xl disabled:opacity-50">
          {isSaving ? 'Saving…' : 'Save memory'}
        </button>
        <button type="button" onClick={onCancel} className="px-5 py-3 text-base text-[var(--text-secondary)] border border-[var(--border-color)] rounded-xl">
          Cancel
        </button>
      </div>
    </form>
  );
};
