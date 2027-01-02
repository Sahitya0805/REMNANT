import React, { useCallback, useEffect, useState } from 'react';
import type { ReliveSteps } from '../ai/relive';
import type { BasketLine, MenuItem, MenuPage } from '../types/relive';
import { BusyError, SignedOutError } from '../utils/ask';
import { VegMark } from './VegMark';

interface MenuPickerProps {
  /** The restaurant, or nothing for Instamart, which is searched instead of browsed. */
  storeId?: string;
  store: string;
  addressId: string;
  vegOnly: boolean;
  steps: ReliveSteps;
  onPick: (line: BasketLine) => void;
  onBack: () => void;
  onSignedOut: () => void;
}

const Row: React.FC<{ item: Omit<MenuItem, 'id'>; note?: string; image?: string; isBusy: boolean; onPick: () => void }> = ({ item, note, image, isBusy, onPick }) => (
  <li>
    <button onClick={onPick} disabled={isBusy || !item.isAvailable} className="menu-item">
      {image && <img src={image} crossOrigin="anonymous" alt="" width={48} height={48} className="w-12 h-12 rounded-full object-cover" />}
      <VegMark isVeg={item.isVeg} />
      <span className="flex-1 min-w-0">
        <span className="block font-semibold">{item.name}</span>
        {(note || !item.isAvailable) && <span className="block text-base text-[var(--text-secondary)]">{item.isAvailable ? note : 'Not available now'}</span>}
      </span>
      {item.price !== undefined && <span className="font-mono-meta">₹{item.price}</span>}
    </button>
  </li>
);

/** The restaurant's own menu. Nothing is suggested: the person picks. */
export const MenuPicker: React.FC<MenuPickerProps> = ({ storeId, store, addressId, vegOnly, steps, onPick, onBack, onSignedOut }) => {
  const [sections, setSections] = useState<MenuPage['sections']>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<BasketLine[] | null>(null);
  const [isBusy, setIsBusy] = useState(Boolean(storeId));
  const [problem, setProblem] = useState<string | null>(null);

  const fail = useCallback((error: unknown) => {
    if (error instanceof SignedOutError) onSignedOut();
    setProblem(error instanceof BusyError ? 'Swiggy limits how often you can ask. Wait a minute, then try again.' : "Swiggy didn't answer. Please try again.");
  }, [onSignedOut]);

  const load = useCallback(async (next: number) => {
    if (!storeId) return;
    setIsBusy(true);
    setProblem(null);
    try {
      const menu = await steps.menu(addressId, storeId, next);
      setSections(last => (next === 1 ? menu.sections : [...last, ...menu.sections]));
      setHasMore(menu.hasMore);
      setPage(next);
    } catch (error) {
      fail(error);
    }
    setIsBusy(false);
  }, [addressId, fail, steps, storeId]);

  useEffect(() => { void load(1); }, [load]);

  const search = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!query.trim()) {
      setFound(null);
      return;
    }
    setIsBusy(true);
    setProblem(null);
    try {
      setFound(await steps.find(addressId, storeId, query.trim()));
    } catch (error) {
      fail(error);
    }
    setIsBusy(false);
  };

  /** The menu lists only names and prices. Sizes and the photo come with the dish itself. */
  const pick = async (item: MenuItem) => {
    setIsBusy(true);
    setProblem(null);
    try {
      const [line] = await steps.find(addressId, storeId, item.name, item.id);
      if (line) {
        onPick(line);
        return;
      }
      setProblem(`${item.name} can't be added right now.`);
    } catch (error) {
      fail(error);
    }
    setIsBusy(false);
  };

  const isShown = (item: { isVeg?: boolean }) => !vegOnly || item.isVeg === true;
  const lists = sections.map(section => ({ ...section, items: section.items.filter(isShown) })).filter(section => section.items.length > 0);
  const results = found?.filter(isShown);

  return (
    <section aria-label={storeId ? `Menu of ${store}` : 'Search Instamart'} className="space-y-6">
      <header className="space-y-2">
        <h2>{storeId ? 'Menu' : 'Search Instamart'}</h2>
        {storeId && <p className="text-[var(--text-secondary)]">{store}</p>}
        <button onClick={onBack} className="link">Back to the order</button>
      </header>

      <form onSubmit={search} role="search" className="menu-search">
        <input value={query} onChange={event => { setQuery(event.target.value); if (!event.target.value) setFound(null); }} maxLength={100} enterKeyHint="search" aria-label={storeId ? 'Search this menu' : 'Search Instamart'} placeholder={storeId ? 'Search this menu' : 'What do you want?'} />
        <button type="submit" disabled={isBusy} className="link">Search</button>
      </form>

      {problem && <div role="alert" className="space-y-2"><p className="text-[var(--problem)]">{problem}</p>{storeId && !found && sections.length === 0 && <button onClick={() => void load(1)} className="link">Try again</button>}</div>}

      {results ? (
        results.length > 0
          ? <ul>{results.map((line, index) => <Row key={index} item={{ name: line.name, price: line.price, isVeg: line.isVeg, isAvailable: true }} note={line.options.join(', ')} image={line.image} isBusy={isBusy} onPick={() => onPick(line)} />)}</ul>
          : !isBusy && !problem && <p>Nothing found for “{query}”.</p>
      ) : lists.map((section, index) => (
        <div key={index}>
          <h3>{section.title}</h3>
          <ul>{section.items.map(item => <Row key={item.id} item={item} isBusy={isBusy} onPick={() => void pick(item)} />)}</ul>
        </div>
      ))}

      {!results && !isBusy && !problem && storeId && lists.length === 0 && !hasMore && <p>Swiggy shows nothing on this menu right now.</p>}
      {isBusy && <p role="status" className="animate-pulse">One moment…</p>}
      {!results && hasMore && !isBusy && <button onClick={() => void load(page + 1)} className="link">Show more of the menu</button>}
    </section>
  );
};
