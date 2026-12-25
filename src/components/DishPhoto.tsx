import React from 'react';
import { dishFor } from '../stage/dishFor';
import { dishPicture } from '../stage/dishes';
import type { OrderMemory } from '../types/memory';
import { photosOf } from '../utils/photo';

/** What someone had: their own photo, Swiggy's photo of it, or else the dish it looks most like. */
export const DishPhoto: React.FC<{ memory: OrderMemory; size?: number }> = ({ memory, size }) => {
  const { photo } = photosOf(memory);
  return (
    <img
      src={photo ?? dishPicture(dishFor(memory))}
      crossOrigin={photo ? 'anonymous' : undefined}
      alt={memory.photo ? 'Your photo of this memory' : ''}
      width={size}
      height={size}
      loading={size ? 'lazy' : undefined}
      className={photo ? 'is-photo' : ''}
      onError={event => {
        const image = event.currentTarget;
        if (!photo || !image.classList.contains('is-photo')) return;
        image.classList.remove('is-photo');
        image.src = dishPicture(dishFor(memory));
      }}
    />
  );
};
