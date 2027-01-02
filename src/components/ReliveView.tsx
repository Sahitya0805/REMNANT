import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { OrderMemory } from '../types/memory';
import type { AddressOption, BasketLine, RelivePlan, Remix } from '../types/relive';
import { liveRelive } from '../ai/relive';
import { practiceRelive } from '../ai/practiceRelive';
import { startingQuantities } from '../ai/request';
import { BusyError, SignedOutError, useIsWaitingForSwiggy } from '../utils/ask';
import { inOrder } from '../ai/inOrder';
import type { StageItem } from '../stage/dishStage';
import { longDate } from '../utils/dates';
import { headingFor } from '../utils/heading';
import { rupees } from '../utils/money';
import { loadImage } from '../utils/photo';
import { dayAndTime, howLongAgo, timesHad, timesInWords } from '../utils/recall';
import { MenuPicker } from './MenuPicker';
import { ReliveBasket } from './ReliveBasket';

interface ReliveViewProps {
  memory: OrderMemory;
  /** All of them, to count how often this was had. */
  memories: OrderMemory[];
  isKept: boolean;
  /** Changes asked for along with the memory. They can be changed again here. */
  firstRemix: Remix;
  isSample: boolean;
  /** Every order here is placed, and the dish has left. */
  isSent: boolean;
  onSent: () => void;
  /** `hasOriginal` is false when everything ordered was a stand-in. */
  onOrdered: (memory: OrderMemory, hasOriginal: boolean) => void;
  /** What to draw when the order isn't what the memory shows, or null for the memory. */
  onShow: (item: StageItem | null) => void;
  onOpenMemory: () => void;
  onClose: () => void;
}

/** The most different items one order can have, as the server checks it. */
const MOST_LINES = 10;

const ACTION = 'line-action is-inline';

const originalNews = ({ store, state, opensAt }: RelivePlan['original']) =>
  state === 'closed' ? `${store} is closed right now${opensAt ? ` (opens ${opensAt})` : ''}.` : `${store} doesn't deliver to this address right now.`;

/** Takes a past order and has it again: find it, check it, bill it, and order it only after a yes. */
export const ReliveView: React.FC<ReliveViewProps> = ({ memory, memories, isKept, firstRemix, isSample, isSent, onSent, onOrdered, onShow, onOpenMemory, onClose }) => {
  const [addresses, setAddresses] = useState<AddressOption[] | null>(null);
  const [suggestedId, setSuggestedId] = useState<string>();
  const [address, setAddress] = useState<AddressOption | null>(null);
  const [plan, setPlan] = useState<RelivePlan | null>(null);
  // How many of each item, once the person has changed any.
  const [amounts, setAmounts] = useState<number[][] | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const [remix, setRemix] = useState(firstRemix);
  const [spent, setSpent] = useState(0);
  const [failure, setFailure] = useState<'signed_out' | 'busy' | 'unavailable' | null>(null);
  // How many of the orders were placed. Past the last one, the dish leaves.
  const placedCount = useRef(0);
  const [busyBasket, setBusyBasket] = useState<number | null>(null);

  const steps = isSample ? practiceRelive : liveRelive;
  const isWaiting = useIsWaitingForSwiggy();

  const fail = (error: unknown) => setFailure(error instanceof SignedOutError ? 'signed_out' : error instanceof BusyError ? 'busy' : 'unavailable');

  // Only the latest search counts, so tapping two changes quickly can't show the first one's answer.
  const latestSearch = useRef(0);

  const search = useCallback(async (to: AddressOption, changes: Remix) => {
    const thisSearch = ++latestSearch.current;
    setAddress(to);
    setPlan(null);
    setAmounts(null);
    setFailure(null);
    placedCount.current = 0;
    try {
      const found = await steps.plan(to.id, memory, changes);
      if (thisSearch === latestSearch.current) setPlan(found);
    } catch (error) {
      if (thisSearch === latestSearch.current) fail(error);
    }
  }, [memory, steps]);

  const start = useCallback(async () => {
    setFailure(null);
    try {
      const found = await steps.addresses();
      setAddresses(found.addresses);
      setSuggestedId(found.suggestedId);
      if (found.addresses.length === 1) await search(found.addresses[0], firstRemix);
    } catch (error) {
      fail(error);
    }
  }, [firstRemix, search, steps]);

  useEffect(() => {
    void start();
  }, [start]);

  const change = (changes: Remix) => {
    const next = { ...remix, ...changes };
    setRemix(next);
    if (address) void search(address, next);
  };

  const quantities = plan ? amounts ?? startingQuantities(plan.baskets, remix.maxPrice) : [];
  const { title, swaps, hasOriginal, shown } = inOrder(memory, plan?.baskets ?? [], quantities);
  const extras = memory.items.filter(item => item.isExtra).map(item => item.name);
  const nothingFits = quantities.length > 0 && quantities.flat().every(quantity => quantity === 0);
  const isBusy = busyBasket !== null;

  // The dish behind the order follows what is in it.
  const shownKey = shown && JSON.stringify(shown);
  useEffect(() => {
    if (!shownKey) {
      onShow(null);
      return;
    }
    const { dish, photo, side } = JSON.parse(shownKey) as StageItem;
    if (!photo) {
      onShow({ dish, isWaiting: true });
      return;
    }
    let isCurrent = true;
    onShow({ dish, isWaiting: true });
    const opens = (url: string) => loadImage(url).then(() => url, () => undefined);
    void Promise.all([photo, side].map(url => url && opens(url))).then(found => {
      if (!isCurrent) return;
      const [first, second] = found.filter(url => url);
      onShow({ dish, photo: first, side: second, isWaiting: !first });
    });
    return () => { isCurrent = false; };
  }, [shownKey, onShow]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key !== 'Escape' || isBusy) return;
      if (isMenuOpen) setIsMenuOpen(false);
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isBusy, isMenuOpen, onClose]);

  useEffect(() => { scroller.current?.scrollTo(0, 0); }, [isMenuOpen]);

  const sorted = [...addresses ?? []].sort((a, b) => Number(b.id === suggestedId) - Number(a.id === suggestedId));

  /** Adds what was picked from the menu, or one more of it if it's already in the order. */
  const add = (line: BasketLine) => {
    setIsMenuOpen(false);
    if (!plan) return;
    const [basket = { server: plan.original.storeId ? 'food' as const : 'im' as const, ...plan.original, lines: [] }, ...others] = plan.baskets;
    const [counts = [], ...otherCounts] = quantities;
    const keyOf = ({ cart }: BasketLine) => JSON.stringify({ ...cart, quantity: 0 });
    const at = basket.lines.findIndex(other => keyOf(other) === keyOf(line));
    setAmounts([at < 0 ? [...counts, 1] : counts.map((count, i) => (i === at ? Math.min(count + 1, line.maxQuantity ?? 20) : count)), ...otherCounts]);
    if (at < 0) setPlan({ ...plan, baskets: [{ ...basket, lines: [...basket.lines, line] }, ...others] });
  };

  const isFromMemory = plan?.baskets.some(basket => basket.lines.some(line => !line.isPicked));
  const isEmpty = plan?.baskets.length === 0;
  const canPick = plan?.original.state === 'open' && (plan.baskets[0]?.lines.length ?? 0) < MOST_LINES;
  const menuName = plan?.original.storeId ? 'See the menu' : 'Search Instamart';
  const times = timesHad(memories, memory);
  const when = dayAndTime(memory);
  const people = memory.companions.filter(name => name.toLowerCase() !== 'solo');
  const lastTime = [
    `${when ? `${when}, ` : ''}${longDate(memory.date)}${howLongAgo(memory) ? ` (${howLongAgo(memory)})` : ''}, from ${memory.restaurantOrStore}${people.length ? ` with ${people.join(', ')}` : ''}.`,
    memory.totalAmount > 0 && `You paid ${rupees(memory.totalAmount)}.`,
    times > 1 && `You've had it ${timesInWords(times)}.`,
  ].filter(Boolean).join(' ');

  return (
    <div role="dialog" aria-modal="true" aria-label={`Relive ${memory.title}`} className={`order-panel ${isSent ? 'is-sent' : ''}`}>
      <div className="bar">
        <span className="font-semibold">Remnant</span>
        {!isBusy && <span className="bar-end"><button onClick={onClose} aria-label="Close">Close</button></span>}
      </div>
      <div ref={scroller} className="order-scroll">
        {isMenuOpen && plan && address && (
          <MenuPicker
            storeId={plan.original.storeId}
            store={plan.original.store}
            addressId={address.id}
            vegOnly={Boolean(remix.vegOnly)}
            steps={steps}
            onPick={add}
            onBack={() => setIsMenuOpen(false)}
            onSignedOut={() => { setIsMenuOpen(false); setFailure('signed_out'); }}
          />
        )}
        {/* Stays in place behind the menu, so it remembers what it put in the cart. */}
        <div hidden={isMenuOpen} className="space-y-6">
        {!isSent && (
          <header>
            <h2 aria-live="polite">{title ?? headingFor(memory).title}</h2>
            {swaps.length > 0 && <p className="text-[var(--accent-text)] font-medium">Instead of {swaps.map(line => line.wanted).join(', ')}</p>}
          </header>
        )}

        {!isSent && (
          <section aria-label="What you remember" className={`recall ${isBusy ? 'is-read' : ''}`}>
            {title && <p className="font-semibold">{headingFor(memory).title}</p>}
            {memory.notes && <p className="recall-note">“{memory.notes}”</p>}
            <p>{lastTime}</p>
            {!isBusy && <button onClick={onOpenMemory} className="link">{isKept ? 'See the memory' : 'Save this memory'}</button>}
          </section>
        )}

        {isSample && !isSent && <p className="text-[var(--text-secondary)]">Practice run with a sample order. Nothing is sent to Swiggy, and prices are made up.</p>}

        {!isBusy && !isSent && (
          <div role="group" aria-label="Change this order" className="choices">
            <button onClick={() => change({ vegOnly: !remix.vegOnly })} aria-pressed={Boolean(remix.vegOnly)}>Veg only</button>
            <button onClick={() => change({ times: remix.times ? undefined : 2 })} aria-pressed={Boolean(remix.times)}>
              {remix.times === 3 ? 'Triple it' : 'Double it'}
            </button>
            {remix.maxPrice && (
              <button onClick={() => change({ maxPrice: undefined })} aria-pressed="true" aria-label={`Remove the ₹${remix.maxPrice} budget`}>Under ₹{remix.maxPrice} ×</button>
            )}
          </div>
        )}

        {!failure && !addresses && <p role="status" className="py-10 text-center animate-pulse">Getting your saved addresses…</p>}

        {addresses?.length === 0 && <p>Your Swiggy account has no saved address. Add one in the Swiggy app, then try again.</p>}

        {addresses && addresses.length > 1 && !address && (
          <section className="space-y-3">
            <h3>Where should it go this time?</h3>
            {sorted.map(option => (
              <button key={option.id} onClick={() => void search(option, remix)} className="address">
                <span className="block font-semibold">{option.label}</span>
                <span className="block text-[var(--text-secondary)]">{option.line}</span>
              </button>
            ))}
          </section>
        )}

        {address && !plan && !failure && (
          <p role="status" className="py-10 text-center animate-pulse">
            Looking for {memory.items.filter(item => !item.isExtra).map(item => item.name).join(', ')} near {address.label}…
          </p>
        )}

        {plan && address && (
          <div className="space-y-6">
            {!isSent && <div className="space-y-2">
              <h3>{isEmpty ? `${plan.missing.length > 1 ? "These aren't" : "This isn't"} available right now` : plan.missing.length > 0 ? (isFromMemory ? 'You can have some of this again' : 'Your pick from the menu') : 'You can have this again'}</h3>
              {plan.original.state !== 'open' && <p>{originalNews(plan.original)}</p>}
              {plan.missing.length > 0 && !isEmpty && !isBusy && <p>Not available right now: {plan.missing.join(', ')}.</p>}
              {extras.length > 0 && <p className="text-base text-[var(--text-secondary)]">Left out, because it came free last time: {extras.join(', ')}.</p>}
              {nothingFits && <p>Nothing here fits under ₹{remix.maxPrice}. You can still add items with the plus button.</p>}
              {addresses && addresses.length > 1 && !isBusy && (
                <p className="text-base text-[var(--text-secondary)]">
                  For {address.label}. <button onClick={() => { latestSearch.current += 1; setAddress(null); setPlan(null); }} className="underline">Change address</button>
                </p>
              )}
              {canPick && !isBusy && <button onClick={() => setIsMenuOpen(true)} className={isEmpty ? `${ACTION} !mt-5` : 'link'}>{menuName}</button>}
            </div>}

            {plan.baskets.map((basket, index) => (
              <ReliveBasket
                key={`${address.id}-${index}`}
                basket={basket}
                quantities={quantities[index]}
                onQuantities={next => setAmounts(quantities.map((list, i) => (i === index ? next : list)))}
                vegOnly={Boolean(remix.vegOnly)}
                budget={remix.maxPrice && remix.maxPrice - spent}
                address={address}
                steps={steps}
                isPractice={isSample}
                isWaiting={isBusy && busyBasket !== index}
                onBusy={busy => setBusyBasket(busy ? index : null)}
                onPlaced={paid => {
                  setSpent(total => total + paid);
                  onOrdered(memory, hasOriginal);
                  placedCount.current += 1;
                  if (placedCount.current === plan.baskets.length) onSent();
                }}
                onSignedOut={() => setFailure('signed_out')}
              />
            ))}

            {!isBusy && !isSent && (
              <button onClick={() => void search(address, remix)} className="link">Search again</button>
            )}

            {plan.calls.length > 0 && !isSent && (
              <details className="text-base text-[var(--text-secondary)]">
                <summary className="cursor-pointer">{plan.calls.length} live checks with Swiggy</summary>
                <ol className="mt-3 space-y-1 font-mono-meta text-base">
                  {plan.calls.map((call, index) => (
                    <li key={index} className="flex justify-between gap-4"><span>{call.server === 'food' ? 'Food' : 'Instamart'} · {call.tool}</span><span>{call.ms} ms</span></li>
                  ))}
                </ol>
              </details>
            )}
          </div>
        )}

        {isWaiting && <p role="status" className="text-center">Swiggy is busy. Trying again in a moment.</p>}

        {failure === 'signed_out' && (
          <div role="alert" className="space-y-3">
            <p>Your Swiggy login has expired. Your saved memories are still here.</p>
            <a href="/api/auth/login" className={ACTION}>Log in with Swiggy</a>
          </div>
        )}
        {(failure === 'unavailable' || failure === 'busy') && (
          <div role="alert" className="space-y-3">
            <p>{failure === 'busy' ? 'Swiggy limits how often you can ask, and you have reached it.' : "Swiggy didn't answer."} Nothing was ordered.{failure === 'busy' && ' Wait a minute, then try again.'}</p>
            <button onClick={() => void (address ? search(address, remix) : start())} className={ACTION}>Try again</button>
          </div>
        )}
        </div>
      </div>
    </div>
  );
};
