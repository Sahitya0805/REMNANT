import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { OrderMemory } from '../types/memory';
import type { AddressOption, RelivePlan, Remix } from '../types/relive';
import { liveRelive, SignedOutError } from '../ai/relive';
import { practiceRelive } from '../ai/practiceRelive';
import { startingQuantities } from '../ai/request';
import { MemoryPicture } from './MemoryPrint';
import { ReliveBasket } from './ReliveBasket';

interface ReliveViewProps {
  memory: OrderMemory;
  /** Changes asked for along with the memory. They can be changed again here. */
  firstRemix: Remix;
  isSample: boolean;
  onOrdered: (memory: OrderMemory) => void;
  onClose: () => void;
}

const CHIP = 'px-4 py-2 rounded-full border border-[var(--border-color)] font-semibold aria-pressed:bg-[var(--accent-color)] aria-pressed:border-[var(--accent-color)] aria-pressed:text-white';

const longDate = (date: string) => {
  const day = new Date(`${date}T12:00:00`);
  return Number.isNaN(day.getTime()) ? date : day.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
};

const originalNews = ({ store, state, opensAt }: RelivePlan['original']) =>
  state === 'closed' ? `${store} is closed right now${opensAt ? ` (opens ${opensAt})` : ''}.` : `${store} doesn't deliver to this address right now.`;

/** Takes a past order and has it again: find it, check it, bill it, and order it only after a yes. */
export const ReliveView: React.FC<ReliveViewProps> = ({ memory, firstRemix, isSample, onOrdered, onClose }) => {
  const [addresses, setAddresses] = useState<AddressOption[] | null>(null);
  const [suggestedId, setSuggestedId] = useState<string>();
  const [address, setAddress] = useState<AddressOption | null>(null);
  const [plan, setPlan] = useState<RelivePlan | null>(null);
  const [remix, setRemix] = useState(firstRemix);
  const [spent, setSpent] = useState(0);
  const [failure, setFailure] = useState<'signed_out' | 'unavailable' | null>(null);
  const [busyBasket, setBusyBasket] = useState<number | null>(null);

  const steps = isSample ? practiceRelive : liveRelive;
  const isTable = memory.category === 'Dineout';

  const fail = (error: unknown) => setFailure(error instanceof SignedOutError ? 'signed_out' : 'unavailable');

  // Only the latest search counts, so tapping two changes quickly can't show the first one's answer.
  const latestSearch = useRef(0);

  const search = useCallback(async (to: AddressOption, changes: Remix) => {
    const thisSearch = ++latestSearch.current;
    setAddress(to);
    setPlan(null);
    setFailure(null);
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
    if (!isTable) void start();
  }, [isTable, start]);

  const change = (changes: Remix) => {
    const next = { ...remix, ...changes };
    setRemix(next);
    if (address) void search(address, next);
  };

  const quantities = plan ? startingQuantities(plan.baskets, remix.maxPrice) : [];
  const nothingFits = quantities.length > 0 && quantities.flat().every(quantity => quantity === 0);
  const isBusy = busyBasket !== null;
  const sorted = [...addresses ?? []].sort((a, b) => Number(b.id === suggestedId) - Number(a.id === suggestedId));

  return (
    <div role="dialog" aria-modal="true" aria-label={`Relive ${memory.title}`} className="fixed inset-0 z-50 overflow-y-auto bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <div className="w-full max-w-2xl mx-auto sm:py-10">
        <div className="relative">
          <MemoryPicture memory={memory} className={`${memory.photo ? 'h-56 sm:h-72' : 'h-32'} sm:rounded-t-2xl [&_.date-stamp]:bottom-6`} showTitle={false} />
          {!isBusy && (
            <button onClick={onClose} aria-label="Close" className="absolute top-3 right-3 p-2.5 rounded-full bg-white text-[#17233B] shadow">
              <X className="w-6 h-6" />
            </button>
          )}
        </div>
        <div className="relative -mt-4 rounded-t-2xl sm:rounded-b-2xl bg-[var(--bg-card)] px-4 sm:px-8 py-6 space-y-7 min-h-[60vh]">
        {isSample && <p className="text-sm font-semibold text-[var(--accent-color)]">Practice run with a sample order. Nothing is sent to Swiggy, and prices are made up.</p>}

        <header className="space-y-2">
          <h2 className="text-3xl sm:text-4xl font-extrabold break-words">{memory.title}</h2>
          <p className="text-lg">"{memory.notes || memory.storyNarrative}"</p>
          <p className="text-sm text-[var(--text-secondary)]">
            {[longDate(memory.date), memory.festivalOrEvent, memory.companions.length ? `with ${memory.companions.join(', ')}` : ''].filter(Boolean).join(', ')}
          </p>
        </header>

        {!isTable && !isBusy && (
          <div role="group" aria-label="Change this order" className="flex flex-wrap gap-2">
            <button onClick={() => change({ vegOnly: !remix.vegOnly })} aria-pressed={Boolean(remix.vegOnly)} className={CHIP}>Veg only</button>
            <button onClick={() => change({ times: remix.times ? undefined : 2 })} aria-pressed={Boolean(remix.times)} className={CHIP}>
              {remix.times === 3 ? 'Triple it' : 'Double it'}
            </button>
            {remix.maxPrice && (
              <button onClick={() => change({ maxPrice: undefined })} aria-pressed="true" aria-label={`Remove the ₹${remix.maxPrice} budget`} className={CHIP}>Under ₹{remix.maxPrice} ×</button>
            )}
          </div>
        )}

        {isTable && <p>This was a table booking. Remnant can order food and groceries again, but it can't book tables yet.</p>}

        {!isTable && !failure && !addresses && <p role="status" className="py-10 text-center animate-pulse">Getting your saved addresses…</p>}

        {addresses?.length === 0 && <p>Your Swiggy account has no saved address. Add one in the Swiggy app, then try again.</p>}

        {addresses && addresses.length > 1 && !address && (
          <section className="space-y-3">
            <h3 className="text-xl font-extrabold">Where should it go this time?</h3>
            {sorted.map(option => (
              <button key={option.id} onClick={() => void search(option, remix)} className="w-full text-left p-4 rounded-xl border border-[var(--border-color)] hover:border-[var(--accent-color)]">
                <span className="block font-bold">{option.label}</span>
                <span className="block text-sm text-[var(--text-secondary)]">{option.line}</span>
              </button>
            ))}
          </section>
        )}

        {address && !plan && !failure && (
          <p role="status" className="py-10 text-center animate-pulse">
            Looking for {memory.items.map(item => item.name).join(', ')} near {address.label}…
          </p>
        )}

        {plan && address && (
          <div className="space-y-6">
            <div className="space-y-2">
              <h3 className="text-2xl font-extrabold">
                {plan.baskets.length === 0 ? "This one can't be repeated right now" : plan.missing.length === 0 ? 'You can have this again' : 'You can have most of this again'}
              </h3>
              {plan.original.state !== 'open' && <p>{originalNews(plan.original)}</p>}
              {plan.missing.length > 0 && <p>Not found: {plan.missing.join(', ')}.</p>}
              {nothingFits && <p>Nothing here fits under ₹{remix.maxPrice}. You can still add items with the plus button.</p>}
              {plan.baskets.length > 1 && <p className="text-[var(--text-secondary)]">It takes {plan.baskets.length} orders, and you confirm each one.</p>}
              {addresses && addresses.length > 1 && !isBusy && (
                <p className="text-sm text-[var(--text-secondary)]">
                  For {address.label}. <button onClick={() => { latestSearch.current += 1; setAddress(null); setPlan(null); }} className="underline">Change address</button>
                </p>
              )}
            </div>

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
                onPlaced={paid => { setSpent(total => total + paid); onOrdered(memory); }}
                onSignedOut={() => setFailure('signed_out')}
              />
            ))}

            {!isBusy && (
              <button onClick={() => void search(address, remix)} className="text-sm underline text-[var(--text-secondary)]">Search again</button>
            )}

            {plan.calls.length > 0 && (
              <details className="text-sm text-[var(--text-secondary)]">
                <summary className="cursor-pointer">{plan.calls.length} live checks with Swiggy</summary>
                <ol className="mt-3 space-y-1 font-mono-meta text-xs">
                  {plan.calls.map((call, index) => (
                    <li key={index} className="flex justify-between gap-4"><span>{call.server === 'food' ? 'Food' : 'Instamart'} · {call.tool}</span><span>{call.ms} ms</span></li>
                  ))}
                </ol>
              </details>
            )}
          </div>
        )}

        {failure === 'signed_out' && (
          <div role="alert" className="space-y-3">
            <p>Your Swiggy login has expired. Your saved memories are still here.</p>
            <a href="/api/auth/login" className="inline-block px-5 py-3 rounded-xl bg-[var(--accent-color)] text-white font-bold">Log in with Swiggy</a>
          </div>
        )}
        {failure === 'unavailable' && (
          <div role="alert" className="space-y-3">
            <p>Swiggy didn't answer. Nothing was ordered.</p>
            <button onClick={() => void (address ? search(address, remix) : start())} className="px-5 py-3 rounded-xl bg-[var(--accent-color)] text-white font-bold">Try again</button>
          </div>
        )}
        </div>
      </div>
    </div>
  );
};
