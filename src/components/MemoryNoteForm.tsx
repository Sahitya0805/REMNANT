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
    <form onSubmit={handleSubmit} className="fields">
      <div className="fields-pair">
        <div>
          <label htmlFor="note-occasion">Occasion</label>
          <input id="note-occasion" value={occasion} onChange={e => setOccasion(e.target.value)} maxLength={80} placeholder="Mom's birthday" />
        </div>
        <div>
          <label htmlFor="note-people">Who was with you?</label>
          <input id="note-people" value={people} onChange={e => setPeople(e.target.value)} maxLength={120} placeholder="Mom, Dad" />
        </div>
      </div>

      <div>
        <label htmlFor="note-text">What do you want to remember?</label>
        <textarea id="note-text" value={note} onChange={e => setNote(e.target.value)} maxLength={1000} rows={3} />
      </div>

      <div className="flex items-center gap-4">
        {photo && <img src={photo} alt="Chosen for this memory" className="w-20 h-20 rounded-full object-cover" />}
        <label className="link cursor-pointer focus-within:outline-2">
          {photo ? 'Change photo' : 'Add a photo'}
          <input type="file" accept="image/*" onChange={handlePhoto} className="sr-only" />
        </label>
        {photo && (
          <button type="button" onClick={() => setPhoto(undefined)} className="link">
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

      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <button type="submit" disabled={isSaving} className="line-action is-inline">
          {isSaving ? 'Saving…' : 'Save memory'}
        </button>
        <button type="button" onClick={onCancel} className="link">
          Cancel
        </button>
      </div>
    </form>
  );
};
