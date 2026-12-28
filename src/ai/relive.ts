import type { OrderMemory } from '../types/memory';
import type { AddressOption, Basket, CartResult, PaymentChoice, PaymentRef, PaymentResult, PlaceResult, RelivePlan, Remix, TrackResult, WantedMeal } from '../types/relive';
import { ask } from '../utils/ask';

export interface PlaceOptions {
  addressId: string;
  basket: Basket;
  payment: PaymentChoice;
  toPay: number;
  again: boolean;
}

/** The steps of ordering a past meal again. The practice run answers them without contacting Swiggy. */
export interface ReliveSteps {
  addresses(): Promise<{ addresses: AddressOption[]; suggestedId?: string }>;
  plan(addressId: string, memory: OrderMemory, remix: Remix): Promise<RelivePlan>;
  cart(addressId: string, basket: Basket, replace: boolean, filled?: Basket): Promise<CartResult>;
  place(options: PlaceOptions): Promise<PlaceResult>;
  payment(ref: PaymentRef, finish: boolean): Promise<PaymentResult>;
  track(orderId: string): Promise<TrackResult>;
}

/** Swiggy asks apps to look addresses up once, not every time. A new one shows up after this long. */
const ADDRESSES_FOR_MS = 10 * 60_000;
let known: { at: number; answer: ReturnType<ReliveSteps['addresses']> } | null = null;

export const forgetAddresses = () => { known = null; };

const send = <T>(body: Record<string, unknown>, canRepeat = false) => ask<T>('/api/relive', { body, canRepeat });

function addresses(): ReturnType<ReliveSteps['addresses']> {
  if (known && Date.now() - known.at < ADDRESSES_FOR_MS) return known.answer;
  const answer: ReturnType<ReliveSteps['addresses']> = send({ step: 'addresses' }, true);
  known = { at: Date.now(), answer };
  answer.then(({ addresses: found }) => { if (!found.length) forgetAddresses(); }, forgetAddresses);
  return answer;
}

const toMeal = (memory: OrderMemory, { vegOnly, times = 1 }: Remix): WantedMeal => ({
  category: memory.category === 'Instamart' ? 'Instamart' : 'Food',
  store: memory.restaurantOrStore,
  storeId: memory.storeId,
  items: memory.items.filter(item => !item.isExtra).map(({ name, quantity, choice }) => ({ name, quantity: Math.min(quantity * times, 50), choice })),
  vegOnly,
});

export const liveRelive: ReliveSteps = {
  addresses,
  plan: (addressId, memory, remix) => send({ step: 'plan', addressId, meal: toMeal(memory, remix) }, true),
  cart: (addressId, basket, replace, filled) => send({ step: 'cart', addressId, basket, replace, filled }),
  place: options => send({ step: 'place', ...options }),
  payment: (ref, finish) => send({ step: 'payment', ref, finish }),
  track: orderId => send({ step: 'track', orderId }),
};
