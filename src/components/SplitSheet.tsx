import React, { useEffect, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import type { OrderMemory } from '../types/memory';
import { longDate } from '../utils/dates';
import { headingFor } from '../utils/heading';
import { rupees } from '../utils/money';
import { splitBill, type Person } from '../utils/split';

const MOST_PEOPLE = 20;
const MOST_SHARES = 9;
/** Words the notes use for company that aren't one person's name. */
const NOT_A_NAME = /^(solo|alone|friends?|family|teammates?|team|colleagues|roommates?)$/i;

/** Divides what an order cost between the people who had it. */
export const SplitSheet: React.FC<{ memory: OrderMemory; onClose: () => void }> = ({ memory, onClose }) => {
  const [people, setPeople] = useState<Person[]>(() => ['You', ...memory.companions.filter(name => !NOT_A_NAME.test(name))].map(name => ({ name, shares: 1 })));
  const [name, setName] = useState('');
  const [news, setNews] = useState('');
  const { title } = headingFor(memory);
  const amounts = splitBill(memory.totalAmount, people);

  useEffect(() => {
    // Caught early, so Escape closes only this and not the memory under it.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const setShares = (index: number, shares: number) => setPeople(list => list.map((person, i) => (i === index ? { ...person, shares } : person)));

  const add = (event: React.FormEvent) => {
    event.preventDefault();
    const added = name.trim();
    if (!added || people.length >= MOST_PEOPLE) return;
    if (people.some(person => person.name.toLowerCase() === added.toLowerCase())) {
      setNews(`${added} is already here.`);
      return;
    }
    setPeople(list => [...list, { name: added, shares: 1 }]);
    setName('');
    setNews('');
  };

  const share = async () => {
    const others = people.map((person, i) => ({ ...person, amount: amounts[i] })).filter((person, i) => i > 0 && person.amount > 0);
    const text = [
      `${title}, ${longDate(memory.date)}`,
      `${rupees(memory.totalAmount)} in all`,
      '',
      ...others.map(person => `${person.name}: ${rupees(person.amount)}`),
    ].join('\n');
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ text });
      } else {
        await navigator.clipboard.writeText(text);
        setNews('Copied. Paste it in your chat.');
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setNews("That couldn't be shared here.");
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Split the bill" className="cover">
      <div className="bar">
        <span className="font-semibold">Remnant</span>
        <span className="bar-end"><button onClick={onClose} autoFocus>Close</button></span>
      </div>
      <div className="page">
        <div className="space-y-3">
          <h1>Split {rupees(memory.totalAmount)}</h1>
          <p className="text-[var(--text-secondary)]">{title}, {longDate(memory.date)}</p>
        </div>

        <ul className="split">
          {people.map((person, i) => (
            <li key={person.name}>
              <span className="split-name"><b>{person.name}</b><span>{person.shares === 0 ? 'Not paying' : person.shares === 1 ? '1 share' : `${person.shares} shares`}</span></span>
              <span className="split-amount">{rupees(amounts[i])}</span>
              <span className="split-steps">
                <button onClick={() => setShares(i, person.shares - 1)} disabled={person.shares === 0} aria-label={`One share less for ${person.name}`}><Minus className="w-4 h-4" /></button>
                <button onClick={() => setShares(i, person.shares + 1)} disabled={person.shares === MOST_SHARES} aria-label={`One share more for ${person.name}`}><Plus className="w-4 h-4" /></button>
                {i > 0 && <button onClick={() => setPeople(list => list.filter(other => other !== person))} aria-label={`Take ${person.name} out`}><X className="w-4 h-4" /></button>}
              </span>
            </li>
          ))}
        </ul>

        <form onSubmit={add} className="ask">
          <input value={name} onChange={event => setName(event.target.value)} aria-label="Add a person" placeholder="Add a friend's name" maxLength={40} enterKeyHint="done" />
          <button type="submit" disabled={!name.trim()} className="link">Add</button>
        </form>

        <div className="space-y-3">
          <button onClick={() => void share()} disabled={people.length < 2 || amounts.slice(1).every(amount => amount === 0)} className="line-action is-inline">Send who owes what</button>
          {people.length < 2 && <p className="text-[var(--text-secondary)]">Add someone to split it with.</p>}
          {news && <p role="status">{news}</p>}
        </div>
      </div>
    </div>
  );
};
