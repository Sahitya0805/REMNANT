import React, { useEffect, useState } from 'react';
import { MemoryExtractor } from '../ai/memoryExtractor';
import type { OrderCategory, OrderMemory } from '../types/memory';

interface AddOrderSheetProps {
  onAdd: (memory: OrderMemory) => void;
  onClose: () => void;
}

/** Types in a meal that Swiggy no longer returns, or that was never on Swiggy. */
export const AddOrderSheet: React.FC<AddOrderSheetProps> = ({ onAdd, onClose }) => {
  const [occasion, setOccasion] = useState('');
  const [item, setItem] = useState('');
  const [store, setStore] = useState('');
  const [category, setCategory] = useState<OrderCategory>('Food');
  const [total, setTotal] = useState('');
  const [date, setDate] = useState(() => new Date().toLocaleDateString('en-CA'));

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const memory = MemoryExtractor.extractMemory({
      title: item.trim(),
      restaurantOrStore: store.trim(),
      category,
      items: [{ name: item.trim(), price: Number(total) || 0, quantity: 1 }],
      date,
    });
    onAdd({ ...memory, festivalOrEvent: occasion.trim() || undefined });
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Add an order" className="cover">
      <div className="bar">
        <span className="font-semibold">Remnant</span>
        <span className="bar-end"><button onClick={onClose}>Close</button></span>
      </div>
      <form onSubmit={submit} className="page fields">
        <h1>Add an order</h1>
        <label>What did you have?<input required autoFocus value={item} onChange={event => setItem(event.target.value)} maxLength={80} placeholder="Masala dosa" /></label>
        <label>Where from?<input required value={store} onChange={event => setStore(event.target.value)} maxLength={80} placeholder="CTR" /></label>
        <label>What was the occasion? (optional)<input value={occasion} onChange={event => setOccasion(event.target.value)} maxLength={80} placeholder="First day at work" /></label>
        <div className="fields-pair">
          <label>When?<input type="date" required value={date} onChange={event => setDate(event.target.value)} /></label>
          <label>Total in ₹ (optional)<input type="number" min="0" inputMode="numeric" value={total} onChange={event => setTotal(event.target.value)} /></label>
        </div>
        <label>
          What kind of order?
          <select value={category} onChange={event => setCategory(event.target.value as OrderCategory)}>
            <option value="Food">Food delivery</option>
            <option value="Instamart">Groceries</option>
            <option value="Dineout">Eating out</option>
          </select>
        </label>
        <button type="submit" className="line-action is-inline">Add this memory</button>
      </form>
    </div>
  );
};
