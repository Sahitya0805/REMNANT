/** 2025-11-14 becomes 14 November 2025. Anything else is shown as it is. */
export const longDate = (date: string) => {
  const day = new Date(`${date}T12:00:00`);
  return Number.isNaN(day.getTime()) ? date : day.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
};

export const monthYear = (date: string) => {
  const day = new Date(`${date}T12:00:00`);
  return Number.isNaN(day.getTime()) ? date : day.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
};
