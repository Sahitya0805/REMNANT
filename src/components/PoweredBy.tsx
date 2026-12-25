import React from 'react';
import type { ReliveServer } from '../types/relive';

const NAMES = { food: 'Swiggy', im: 'Instamart', dineout: 'Dineout' } as const;

/** Swiggy's required attribution: its square logo, unaltered, beside the exact wording. */
export const PoweredBy: React.FC<{ server: ReliveServer | 'dineout' }> = ({ server }) => (
  <span className="powered-by inline-flex items-center gap-2 p-2 text-base font-sans text-[var(--text-primary)] whitespace-nowrap">
    <img src={`/brand/${NAMES[server].toLowerCase()}.jpg`} alt="" width={32} height={32} className="rounded-[20%]" />
    Powered by {NAMES[server]}
  </span>
);
