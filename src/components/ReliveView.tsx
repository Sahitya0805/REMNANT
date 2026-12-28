import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { OrderMemory } from '../types/memory';
import type { AddressOption, RelivePlan, Remix } from '../types/relive';
import { liveRelive } from '../ai/relive';
import { practiceRelive } from '../ai/practiceRelive';
import { startingQuantities } from '../ai/request';
import { BusyError, SignedOutError, useIsWaitingForSwiggy } from '../utils/ask';
import { longDate } from '../utils/dates';
import { headingFor } from '../utils/heading';
import { ReliveBasket } from './ReliveBasket';

interface ReliveViewProps {
  memory: OrderMemory;
  /** Changes asked for along with the memory. They can be changed again here. */
  firstRemix: Remix;
  isSample: boolean;
  /** Every order here is placed, and the dish has left. */
  isSent: boolean;
  onSent: () => void;
  onOrdered: (memory: OrderMemory) => void;
  onClose: () => void;
}

const ACTION = 'line-action is-inline';

const originalNews = ({ store, state, opensAt }: RelivePlan['original']) =>
  state === 'closed' ? `${store} is closed right now${opensAt ? ` (opens ${opensAt})` : ''}.` : `${store} doesn't deliver to this address right now.`;

/** Takes a past order and has it again: find it, check it, bill it, and order it only after a yes. */
export const ReliveView: React.FC<ReliveViewProps> = ({ memory, firstRemix, isSample, isSent, onSent, onOrdered, onClose }) => {
  const [addresses, setAddresses] = useState<AddressOption[] | null>(null);
  const [suggestedId, setSuggestedId] = useState<string>();
  const [address, setAddress] = useState<AddressOption | null>(null);
  const [plan, setPlan] = useState<RelivePlan | null>(null);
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

  const quantities = plan ? startingQuantities(plan.baskets, remix.maxPrice) : [];
  const extras = memory.items.filter(item => item.isExtra).map(item => item.name);
  const nothingFits = quantities.length > 0 && quantities.flat().every(quantity => quantity === 0);
  const isBusy = busyBasket !== null;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !isBusy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isBusy, onClose]);
  const sorted = [...addresses ?? []].sort((a, b) => Number(b.id === suggestedId) - Number(a.id === suggestedId));

  return (
    <div role="dialog" aria-modal="true" aria-label={`Relive ${memory.title}`} className={`order-panel ${isSent ? 'is-sent' : ''}`}>
      <div className="bar">
        <span className="font-semibold">Remnant</span>
        {!isBusy && <span className="bar-end"><button onClick={onClose} aria-label="Close">Close</button></span>}
      </div>
      <div className="order-scroll space-y-6">
        {!isSent && (
          <header>
            <h2>{headingFor(memory).title}</h2>
            <p className="text-[var(--text-secondary)]">
              {[longDate(memory.date), memory.companions.length ? `with ${memory.companions.join(', ')}` : ''].filter(Boolean).join(', ')}
            </p>
          </header>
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
              <h3>
                {plan.baskets.length === 0 ? "This one can't be repeated right now" : plan.missing.length === 0 ? 'You can have this again' : 'You can have most of this again'}
              </h3>
              {plan.original.state !== 'open' && <p>{originalNews(plan.original)}</p>}
              {plan.missing.length > 0 && <p>Not found: {plan.missing.join(', ')}.</p>}
              {extras.length > 0 && <p className="text-base text-[var(--text-secondary)]">Left out, because it came free last time: {extras.join(', ')}.</p>}
              {nothingFits && <p>Nothing here fits under ₹{remix.maxPrice}. You can still add items with the plus button.</p>}
              {plan.baskets.length > 1 && <p className="text-[var(--text-secondary)]">It takes {plan.baskets.length} orders, and you confirm each one.</p>}
              {addresses && addresses.length > 1 && !isBusy && (
                <p className="text-base text-[var(--text-secondary)]">
                  For {address.label}. <button onClick={() => { latestSearch.current += 1; setAddress(null); setPlan(null); }} className="underline">Change address</button>
                </p>
              )}
            </div>}

            {plan.baskets.map((basket, index) => (
              <ReliveBasket
                key={`${address.id}-${index}`}
                basket={basket}
                startAt={quantities[index]}
                vegOnly={Boolean(remix.vegOnly)}
                budget={remix.maxPrice && remix.maxPrice - spent}
                address={address}
                steps={steps}
                isPractice={isSample}
                isWaiting={isBusy && busyBasket !== index}
                onBusy={busy => setBusyBasket(busy ? index : null)}
                onPlaced={paid => {
                  setSpent(total => total + paid);
                  onOrdered(memory);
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
  );
};
