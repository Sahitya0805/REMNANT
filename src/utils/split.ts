export interface Person {
  name: string;
  /** How many shares they pay for. Two for someone paying for a friend as well. */
  shares: number;
}

/** Divides an amount by shares. Leftover paise go one each to the first people, so it always adds up to the bill. */
export function splitBill(total: number, people: Person[]): number[] {
  const paise = Math.round(total * 100);
  const shares = people.reduce((sum, person) => sum + person.shares, 0);
  if (!shares) return people.map(() => 0);
  const each = people.map(person => Math.floor((paise * person.shares) / shares));
  let left = paise - each.reduce((sum, amount) => sum + amount, 0);
  return each.map((amount, i) => {
    const extra = left > 0 && people[i].shares > 0 ? 1 : 0;
    left -= extra;
    return (amount + extra) / 100;
  });
}
