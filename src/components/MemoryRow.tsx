import React from 'react';
import type { OrderMemory } from '../types/memory';
import { headingFor } from '../utils/heading';
import { DishPhoto } from './DishPhoto';

interface MemoryRowProps {
  memory: OrderMemory;
  /** The action goes back to the place, even if the meal was delivered. */
  forTable?: boolean;
  onShow: (memory: OrderMemory) => void;
  onRelive: (memory: OrderMemory) => void;
}

export const MemoryRow: React.FC<MemoryRowProps> = ({ memory, forTable, onShow, onRelive }) => {
  const { title, line } = headingFor(memory);
  const action = forTable || memory.category === 'Dineout' ? 'Book' : 'Order';
  return (
    <li className="row">
      <button onClick={() => onShow(memory)} className="row-main">
        <DishPhoto memory={memory} size={72} />
        <span>
          <b>{title}</b>
          <span className="row-line">{line}</span>
        </span>
      </button>
      <button onClick={() => onRelive(memory)} aria-label={`${action} ${title} again`} className="link">{action} again</button>
    </li>
  );
};
