import React, { useState } from 'react';
import type { OrderMemory, OrderCategory } from '../types/memory';
import { MemoryExtractor } from '../ai/memoryExtractor';
import { ShoppingBag, X } from 'lucide-react';

interface SwiggySyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddMemory: (mem: OrderMemory) => void;
  isLive: boolean;
  onSync: () => Promise<boolean>;
}

export const SwiggySyncModal: React.FC<SwiggySyncModalProps> = ({
  isOpen,
  onClose,
  onAddMemory,
  isLive,
  onSync
}) => {
  const [activeMode, setActiveMode] = useState<'sync' | 'manual'>('sync');
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncFailed, setSyncFailed] = useState(false);

  const [title, setTitle] = useState('');
  const [store, setStore] = useState('');
  const [category, setCategory] = useState<OrderCategory>('Food');
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [userMood, setUserMood] = useState('');
  const [userWeather, setUserWeather] = useState('');
  const [date, setDate] = useState(() => new Date().toLocaleDateString('en-CA'));

  if (!isOpen) return null;

  const handleSync = async () => {
    setIsSyncing(true);
    setSyncFailed(false);
    const synced = await onSync();
    setIsSyncing(false);
    if (synced) onClose();
    else setSyncFailed(true);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !store || !itemName || !date) return;

    const newMemory = MemoryExtractor.extractMemory({
      title,
      restaurantOrStore: store,
      category,
      items: [{ name: itemName, price: parseFloat(itemPrice) || 0, quantity: 1 }],
      date,
      userMood,
      userWeather
    });

    onAddMemory(newMemory);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
      <div className="sheet max-h-full overflow-y-auto rounded-3xl max-w-lg w-full p-6 border border-[var(--border-color)] space-y-6 relative bg-[var(--bg-card)] shadow-2xl">
        
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-xl bg-[var(--bg-primary)] hover:bg-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-color)]/10 border border-[var(--accent-color)]/40 flex items-center justify-center text-[var(--accent-text)]">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-extrabold text-xl text-[var(--text-primary)]">Bring in your orders</h3>
            <p className="text-base text-[var(--text-secondary)]">From Swiggy, or typed in yourself.</p>
          </div>
        </div>

        <div className="flex bg-[var(--bg-primary)] p-1 rounded-xl border border-[var(--border-color)] text-base font-semibold">
          <button
            onClick={() => setActiveMode('sync')}
            className={`flex-1 py-2 rounded-lg transition-all ${
              activeMode === 'sync' ? 'bg-[var(--accent-color)] text-[var(--on-accent)] font-extrabold shadow-sm' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            From Swiggy
          </button>
          <button
            onClick={() => setActiveMode('manual')}
            className={`flex-1 py-2 rounded-lg transition-all ${
              activeMode === 'manual' ? 'bg-[var(--accent-color)] text-[var(--on-accent)] font-extrabold shadow-sm' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Type one in
          </button>
        </div>

        {activeMode === 'sync' ? (
          <div className="space-y-4 text-center py-4">
            <p className="text-base text-[var(--text-secondary)]">
              {isLive
                ? 'Loads your 15 latest Food orders and the last 15 days of Instamart. Swiggy has no Dineout history to load.'
                : 'Log in on Swiggy to replace the sample orders with your own.'}
            </p>
            {syncFailed && <p role="alert" className="text-base text-[var(--problem)]">Swiggy didn't respond. Please try again.</p>}
            {isLive ? (
              <button
                onClick={handleSync}
                disabled={isSyncing}
                className="w-full py-3.5 bg-[var(--accent-color)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-extrabold text-base rounded-xl flex items-center justify-center gap-2 transition-all disabled:opacity-50"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{isSyncing ? 'Refreshing…' : 'Refresh my Swiggy orders'}</span>
              </button>
            ) : (
              <a
                href="/api/auth/login"
                className="w-full py-3.5 bg-[var(--accent-color)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-extrabold text-base rounded-xl flex items-center justify-center gap-2 transition-all"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Log in with Swiggy</span>
              </a>
            )}
          </div>
        ) : (
          <form onSubmit={handleManualSubmit} className="space-y-3 text-base">
            <div>
              <label className="block text-[var(--text-secondary)] font-semibold mb-1">Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Cold Coffee during late night exam prep"
                className="w-full bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-[var(--text-primary)] outline-none focus:border-[var(--accent-color)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[var(--text-secondary)] font-semibold mb-1">Restaurant or store</label>
                <input
                  type="text"
                  required
                  value={store}
                  onChange={(e) => setStore(e.target.value)}
                  placeholder="Blue Tokai"
                  className="w-full bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-[var(--text-primary)] outline-none focus:border-[var(--accent-color)]"
                />
              </div>
              <div>
                <label className="block text-[var(--text-secondary)] font-semibold mb-1">Type</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as OrderCategory)}
                  className="w-full bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-[var(--text-primary)] outline-none focus:border-[var(--accent-color)]"
                >
                  <option value="Food">Food</option>
                  <option value="Instamart">Instamart Grocery</option>
                  <option value="Dineout">Dineout Booking</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[var(--text-secondary)] font-semibold mb-1">Item</label>
                <input
                  type="text"
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="Vietnamese Cold Brew"
                  className="w-full bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-[var(--text-primary)] outline-none focus:border-[var(--accent-color)]"
                />
              </div>
              <div>
                <label className="block text-[var(--text-secondary)] font-semibold mb-1">Total (₹)</label>
                <input
                  type="number"
                  required
                  min="0"
                  value={itemPrice}
                  onChange={(e) => setItemPrice(e.target.value)}
                  className="w-full bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-[var(--text-primary)] outline-none focus:border-[var(--accent-color)]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="remnant-date" className="block text-[var(--text-secondary)] font-semibold mb-1">Date</label>
              <input
                id="remnant-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-[var(--text-primary)] outline-none focus:border-[var(--accent-color)] "
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[var(--text-secondary)] font-semibold mb-1">Mood (optional)</label>
                <input
                  type="text"
                  value={userMood}
                  onChange={(e) => setUserMood(e.target.value)}
                  placeholder="Exhausted & Focused"
                  className="w-full bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-[var(--text-primary)] outline-none focus:border-[var(--accent-color)]"
                />
              </div>
              <div>
                <label className="block text-[var(--text-secondary)] font-semibold mb-1">Weather (optional)</label>
                <input
                  type="text"
                  value={userWeather}
                  onChange={(e) => setUserWeather(e.target.value)}
                  placeholder="Rainy ⛈️ / Late Night 🌙"
                  className="w-full bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-xl px-3 py-2 text-[var(--text-primary)] outline-none focus:border-[var(--accent-color)]"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3 bg-[var(--accent-color)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-extrabold text-base rounded-xl transition-all mt-2"
            >
              Add this memory
            </button>
          </form>
        )}

      </div>
    </div>
  );
};
