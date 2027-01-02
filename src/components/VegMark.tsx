import React from 'react';

/** The square mark that Indian food labels use. */
export const VegMark: React.FC<{ isVeg?: boolean }> = ({ isVeg }) => {
  if (isVeg === undefined) return null;
  const colour = isVeg ? '#1E8E3E' : '#B3261E';
  return (
    <span role="img" aria-label={isVeg ? 'Veg' : 'Non-veg'} className="mt-1 w-4 h-4 shrink-0 border-2 rounded-sm bg-white flex items-center justify-center" style={{ borderColor: colour }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: colour }} />
    </span>
  );
};
