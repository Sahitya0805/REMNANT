import React from 'react';
import type { ReliveServer } from '../types/relive';

/** Swiggy's required attribution: its square logo, unaltered, beside the exact wording. */
export const PoweredBy: React.FC<{ server: ReliveServer }> = ({ server }) => (
  <span className="powered-by inline-flex items-center gap-2 p-2 text-base font-sans text-[var(--text-primary)] whitespace-nowrap">
    <img src={server === 'food' ? '/brand/swiggy.jpg' : '/brand/instamart.jpg'} alt="" width={32} height={32} className="rounded-[20%]" />
    Powered by {server === 'food' ? 'Swiggy' : 'Instamart'}
  </span>
);
