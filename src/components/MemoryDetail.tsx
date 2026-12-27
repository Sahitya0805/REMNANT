import React, { useEffect, useState } from 'react';
import { NOT_RECORDED } from '../ai/semanticSearch';
import { dishFor } from '../stage/dishFor';
import type { OrderMemory } from '../types/memory';
import { photosOf } from '../utils/photo';
import { DishPhoto } from './DishPhoto';
import { longDate } from '../utils/dates';
import { headingFor } from '../utils/heading';
import { rupees } from '../utils/money';
import { downloadReminder } from '../utils/occasions';
import { MemoryNoteForm } from './MemoryNoteForm';
import type { PictureRequest } from './PictureSheet';

interface MemoryDetailProps {
  memory: OrderMemory;
  isKept: boolean;
  isSample: boolean;
  onSave: (memory: OrderMemory) => Promise<boolean>;
  onForget: (id: string) => Promise<boolean>;
  onClose: () => void;
  onRelive: (memory: OrderMemory) => void;
  onTable: (memory: OrderMemory) => void;
  onSplit: (memory: OrderMemory) => void;
  onShare: (picture: PictureRequest) => void;
}

/** One memory in full: the story, the order, and a form to save or change it. */
export const MemoryDetail: React.FC<MemoryDetailProps> = ({ memory, isKept, isSample, onSave, onForget, onClose, onRelive, onTable, onSplit, onShare }) => {
  // Saving is why an unsaved memory was opened, so its form is ready.
  const [isEditing, setIsEditing] = useState(!isKept);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const { title, line } = headingFor(memory);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const details = [
    ['With', memory.companions.join(', ')],
    ['Weather', memory.weather],
    ['Mood', memory.mood],
    ['Had again', memory.relivedOn?.map(longDate).join(', ')],
  ].filter(([, value]) => value && value !== NOT_RECORDED);

  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="cover">
      <div className="bar">
        <span className="font-semibold">Remnant</span>
        <span className="bar-end"><button onClick={onClose}>Close</button></span>
      </div>
      <div className="page detail">
        <div className="detail-picture">
          <DishPhoto memory={memory} />
        </div>

        <div className="space-y-8">
          <div className="space-y-3">
            <h1>{title}</h1>
            <p className="text-[var(--text-secondary)]">
              {[memory.restaurantOrStore, longDate(memory.date), memory.time].filter(Boolean).join(', ')}
            </p>
            {!isEditing && <p className="page-lead">{memory.notes || memory.storyNarrative}</p>}
          </div>

          {isEditing ? (
            <MemoryNoteForm
              memory={memory}
              isSample={isSample}
              onSave={async updated => {
                const isSaved = await onSave(updated);
                if (isSaved) setIsEditing(false);
                return isSaved;
              }}
              onCancel={() => (isKept ? setIsEditing(false) : onClose())}
            />
          ) : (
            <>
              <dl className="bill">
                {memory.items.map((item, index) => (
                  <div key={index}><dt>{item.quantity} × {item.name}</dt><dd>{item.price > 0 && rupees(item.price)}</dd></div>
                ))}
                {memory.totalAmount > 0 && <div className="bill-total"><dt>Total</dt><dd>{rupees(memory.totalAmount)}</dd></div>}
                {details.map(([label, value]) => <div key={label} className="text-[var(--text-secondary)]"><dt>{label}</dt><dd>{value}</dd></div>)}
              </dl>

              <button onClick={() => onRelive(memory)} className="line-action is-inline">{memory.category === 'Dineout' ? 'Book again' : 'Order again'}</button>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                {memory.category === 'Food' && <button onClick={() => onTable(memory)} className="link">Book a table there</button>}
                {memory.totalAmount > 0 && <button onClick={() => onSplit(memory)} className="link">Split the bill</button>}
                <button onClick={() => onShare({ dish: dishFor(memory), ...photosOf(memory), title, lines: [line] })} className="link">Share as a picture</button>
                <button onClick={() => setIsEditing(true)} className="link">{isKept ? 'Edit this memory' : 'Save this memory'}</button>
                {isKept && !isSample && memory.festivalOrEvent && memory.category !== 'Dineout' && (
                  <button onClick={() => downloadReminder(memory)} className="link">Remind me next time</button>
                )}
                {isKept && !isDeleting && <button onClick={() => setIsDeleting(true)} className="link">Delete</button>}
                {isDeleting && (
                  <>
                    <span>Delete your saved copy, note and photo?</span>
                    <button onClick={async () => { if (await onForget(memory.id)) onClose(); else setDeleteFailed(true); }} className="btn-danger">Delete</button>
                    <button onClick={() => setIsDeleting(false)} className="link">Keep it</button>
                  </>
                )}
                {deleteFailed && <p role="alert" className="text-[var(--problem)]">That couldn't be deleted. Please try again.</p>}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
