import React from 'react';
import type { OrderMemory } from '../types/memory';
import { dishFor } from '../stage/dishFor';
import { dishPicture } from '../stage/dishes';
import { headingFor } from '../utils/heading';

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
        <img src={memory.photo ?? dishPicture(dishFor(memory))} alt="" width={72} height={72} loading="lazy" className={memory.photo ? 'is-photo' : ''} />
        <span>
          <b>{title}</b>
          <span className="row-line">{line}</span>
        </span>
      </button>
      <button onClick={() => onRelive(memory)} aria-label={`${action} ${title} again`} className="link">{action} again</button>
    </li>
  );
};
