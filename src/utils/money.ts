/** "₹1,700", or "₹1,700.50" when there are paise. Never rounded to the rupee. */
export const rupees = (amount: number) => {
  const exact = Math.round(amount * 100) / 100;
  return `₹${exact.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(exact) ? 0 : 2, maximumFractionDigits: 2 })}`;
};
