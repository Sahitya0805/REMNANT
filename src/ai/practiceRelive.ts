import type { Basket, BasketLine, Bill, PaymentChoice } from '../types/relive';
import type { ReliveSteps } from './relive';

const PAYMENTS: PaymentChoice[] = [
  { id: 'practice-upi', label: 'Google Pay', kind: 'upi' },
  { id: 'Cash', label: 'Pay on delivery', kind: 'cash' },
];
const FOOD_LIMIT = 1000;

const pause = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms); });

function toBill(basket: Basket): Bill {
  const items = basket.lines.map(line => ({ name: line.name, quantity: line.quantity, price: (line.price ?? 0) * line.quantity }));
  const itemTotal = items.reduce((sum, item) => sum + item.price, 0);
  const isFood = basket.server === 'food';
  const delivery = isFood ? 35 : 0;
  const taxes = isFood ? Math.round(itemTotal * 0.05) : 12;
  const toPay = itemTotal + delivery + taxes;
  return {
    items,
    charges: [
      { label: 'Items', value: `₹${itemTotal}` },
      { label: 'Delivery', value: `₹${delivery}` },
      { label: 'Taxes and charges', value: `₹${taxes}` },
    ],
    toPay,
    ...(isFood && toPay > FOOD_LIMIT ? { overLimit: FOOD_LIMIT } : {}),
  };
}

/**
 * Lets someone try the whole flow on the sample orders. It never contacts Swiggy, and the screen says so.
 * To show how gaps are filled, the last dish of a longer food order is treated as sold out.
 */
export const practiceRelive: ReliveSteps = {
  addresses: async () => ({ addresses: [{ id: 'practice', label: 'Home', line: 'A made-up address for practice' }] }),

  async plan(_addressId, memory) {
    await pause(1400);
    const isFood = memory.category === 'Food';
    const toLine = (item: (typeof memory.items)[number], index: number): BasketLine => ({
      wanted: item.name,
      name: item.name,
      quantity: item.quantity,
      price: item.price,
      options: [],
      same: true,
      cart: { spinId: `practice-${index}`, skuId: `practice-${index}`, quantity: item.quantity },
    });
    const lines = memory.items.map(toLine);
    const soldOut = isFood && lines.length > 1 ? lines.pop() : undefined;
    const baskets: Basket[] = [{
      server: isFood ? 'food' : 'im',
      store: isFood ? memory.restaurantOrStore : 'Instamart',
      isOriginalStore: true,
      lines,
    }];
    if (soldOut) baskets.push({ server: 'im', store: 'Instamart', isOriginalStore: false, lines: [{ ...soldOut, same: false }] });
    return { original: { store: memory.restaurantOrStore, state: 'open' }, baskets, missing: [], calls: [] };
  },

  async cart(_addressId, basket) {
    await pause(700);
    const bill = toBill(basket);
    return { state: 'ready', bill, payments: bill.overLimit ? [] : PAYMENTS };
  },

  async place() {
    await pause(900);
    return { state: 'placed' };
  },

  payment: async () => ({ state: 'placed' }),
};
