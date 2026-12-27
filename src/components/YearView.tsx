import React, { useState } from 'react';
import { isLateNight } from '../ai/semanticSearch';
import { TimelineGenerator } from '../ai/timelineGenerator';
import { dishFor } from '../stage/dishFor';
import type { OrderMemory } from '../types/memory';
import { photosOf } from '../utils/photo';
import { DishPhoto } from './DishPhoto';
import { headingFor, titleFor } from '../utils/heading';
import { rupees } from '../utils/money';
import { SpendingChart } from './SpendingChart';
import type { PictureRequest } from './PictureSheet';
import type { Reel } from './ReelView';

interface YearViewProps {
  memories: OrderMemory[];
  isSample: boolean;
  onShare: (picture: PictureRequest) => void;
  onPlay: (reel: Reel) => void;
}

const times = (count: number) => (count === 2 ? 'twice' : `${count} times`);

/** A year of meals in a few lines, counted only from the orders on hand. */
export const YearView: React.FC<YearViewProps> = ({ memories, isSample, onShare, onPlay }) => {
  const years = [...new Set(memories.map(memory => memory.date.slice(0, 4)))].sort().reverse();
  const [chosen, setChosen] = useState(years[0]);
  const year = years.includes(chosen) ? chosen : years[0];
  const meals = memories.filter(memory => memory.date.startsWith(year));

  if (!meals.length) {
    return (
      <div className="page">
        <h1>Your year in meals</h1>
        <p className="page-lead">There are no meals to count yet.</p>
      </div>
    );
  }

  const { totalSpent, topStore, topItem, biggestOrder } = TimelineGenerator.generateFoodWrapped(meals);
  const lateNights = meals.filter(isLateNight).length;
  const occasions = new Set(meals.flatMap(memory => memory.festivalOrEvent ?? [])).size;
  const star = (topItem.count > 1 && meals.find(memory => memory.items.some(item => item.name === topItem.name))) || biggestOrder;
  const biggest = biggestOrder.festivalOrEvent ?? (titleFor(biggestOrder.items, true) || biggestOrder.title);
  const paid = meals.filter(memory => memory.totalAmount > 0);

  const facts = [
    [`${meals.length}`, meals.length === 1 ? 'meal' : 'meals'],
    ...(occasions ? [[`${occasions}`, occasions === 1 ? 'occasion' : 'occasions']] : []),
    ...(lateNights ? [[`${lateNights}`, lateNights === 1 ? 'late night' : 'late nights']] : []),
    ...(totalSpent ? [[rupees(totalSpent), 'in all']] : []),
  ];
  const sentences = [
    ...(topItem.count > 1 ? [`You had ${topItem.name} ${times(topItem.count)}.`] : []),
    ...(topStore.count > 1 ? [`You went back to ${topStore.name} ${times(topStore.count)}.`] : []),
    ...(biggestOrder.totalAmount ? [`Your biggest order was ${biggest}, ${rupees(biggestOrder.totalAmount)}.`] : []),
  ];

  // What was spent stays off anything that is shared.
  const title = `My ${year} in meals`;
  const lines = [
    facts.filter(([, label]) => label !== 'in all').map(fact => fact.join(' ')).join(', '),
    ...(topItem.count > 1 ? [`${topItem.name}, ${times(topItem.count)}`] : []),
  ];

  return (
    <div className="page detail">
      <div className="detail-picture">
        <DishPhoto memory={star} />
      </div>
      <div className="space-y-8">
        <h1>Your {year} in meals</h1>
        {years.length > 1 && (
          <div role="group" aria-label="Year" className="choices">
            {years.map(each => <button key={each} onClick={() => setChosen(each)} aria-pressed={each === year}>{each}</button>)}
          </div>
        )}
        <dl className="numbers">
          {facts.map(([number, label]) => <div key={label}><dt>{label}</dt><dd>{number}</dd></div>)}
        </dl>
        <div className="page-lead space-y-1">{sentences.map(sentence => <p key={sentence}>{sentence}</p>)}</div>
        {paid.length > 1 && <SpendingChart key={year} year={year} memories={paid} />}
        {paid.length > 1 && (
          <details key={year}>
            <summary className="link">See how {rupees(totalSpent)} adds up</summary>
            <dl className="bill mt-5">
              {paid.map(memory => <div key={memory.id}><dt>{headingFor(memory).title}</dt><dd>{rupees(memory.totalAmount)}</dd></div>)}
              <div className="bill-total"><dt>Total</dt><dd>{rupees(totalSpent)}</dd></div>
            </dl>
          </details>
        )}
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
          <button onClick={() => onPlay({ title, lines, memories: meals })} className="line-action is-inline">Play my year</button>
          <button onClick={() => onShare({ dish: dishFor(star), ...photosOf(star), title, lines })} className="link">Share as a picture</button>
        </div>
        <p className="text-[var(--text-secondary)]">
          {isSample ? 'Counted from sample orders.' : `Counted from the ${meals.length} on this page. Swiggy shares only your latest orders, so save the ones you want to keep counting.`}
        </p>
      </div>
    </div>
  );
};
