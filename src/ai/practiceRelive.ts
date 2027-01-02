import type { Basket, BasketLine, Bill, MenuItem, PaymentChoice } from '../types/relive';
import type { ReliveSteps } from './relive';

/** The kinds of payment Swiggy can offer. On a real order, Swiggy decides which of them appear. */
const PAYMENTS: PaymentChoice[] = [
  { id: 'practice-gpay', label: 'Google Pay', kind: 'upi' },
  { id: 'practice-phonepe', label: 'PhonePe', kind: 'upi' },
  { id: 'practice-paytm', label: 'Paytm', kind: 'upi' },
  { id: 'practice-qr', label: 'Scan a UPI QR code', kind: 'qr' },
  { id: 'SwiggyPay', label: 'Swiggy Money', kind: 'wallet' },
  { id: 'Cash', label: 'Pay on delivery', kind: 'cash' },
];
const MENU: MenuItem[] = [
  { id: 'practice-rice', name: 'Jeera Rice', price: 140, isVeg: true, isAvailable: true },
  { id: 'practice-naan', name: 'Butter Naan', price: 60, isVeg: true, isAvailable: true },
  { id: 'practice-tikka', name: 'Chicken Tikka', price: 280, isVeg: false, isAvailable: true },
  { id: 'practice-lassi', name: 'Sweet Lassi', price: 90, isVeg: true, isAvailable: true },
];
const MEAT = /chicken|mutton|egg|fish|prawn|pork|chashu|pepperoni|lamb|beef/i;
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
 * To show what happens then, the last dish of a longer food order is treated as sold out.
 */
export const practiceRelive: ReliveSteps = {
  addresses: async () => ({ addresses: [{ id: 'practice', label: 'Home', line: 'A made-up address for practice' }] }),

  async plan(_addressId, memory, { times = 1, vegOnly }) {
    await pause(1400);
    const isFood = memory.category === 'Food';
    const toLine = (item: (typeof memory.items)[number], index: number): BasketLine => ({
      wanted: item.name,
      name: item.name,
      quantity: item.quantity * times,
      price: item.price,
      options: [],
      same: true,
      cart: { spinId: `practice-${index}`, skuId: `practice-${index}`, quantity: item.quantity * times },
    });
    // The samples don't say which dishes are veg, so practice can only leave out the ones named after meat.
    const items = vegOnly ? memory.items.filter(item => !MEAT.test(item.name)) : memory.items;
    const lines = items.map(toLine);
    if (isFood && lines.length > 1) lines.pop();
    const missing = memory.items.map(item => item.name).filter(name => !lines.some(line => line.name === name));
    const original = { store: memory.restaurantOrStore, storeId: isFood ? 'practice' : undefined, state: 'open' as const };
    if (!lines.length) return { original, baskets: [], missing, calls: [] };
    const baskets: Basket[] = [{
      server: isFood ? 'food' : 'im',
      store: isFood ? memory.restaurantOrStore : 'Instamart',
      lines,
    }];
    return { original, baskets, missing, calls: [] };
  },

  async menu() {
    await pause(500);
    return { sections: [{ title: 'Made-up menu for practice', items: MENU }], hasMore: false };
  },

  async find(_addressId, _storeId, query, itemId) {
    await pause(300);
    return MENU.filter(item => (itemId ? item.id === itemId : item.name.toLowerCase().includes(query.trim().toLowerCase()))).map(item => ({
      wanted: item.name, name: item.name, quantity: 1, price: item.price, isVeg: item.isVeg, options: [], same: true, isPicked: true,
      cart: { spinId: item.id, skuId: item.id, quantity: 1 },
    }));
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
  track: async () => ({ isFinished: true }),
};
