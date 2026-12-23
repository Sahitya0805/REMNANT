import type { OrderMemory } from '../types/memory';
import type { AddressOption, Basket, CartResult, PaymentChoice, PaymentRef, PaymentResult, PlaceResult, RelivePlan, WantedMeal } from '../types/relive';

export class SignedOutError extends Error {}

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
  plan(addressId: string, memory: OrderMemory): Promise<RelivePlan>;
  cart(addressId: string, basket: Basket, replace: boolean): Promise<CartResult>;
  place(options: PlaceOptions): Promise<PlaceResult>;
  payment(ref: PaymentRef, finish: boolean): Promise<PaymentResult>;
}

async function ask<T>(body: Record<string, unknown>): Promise<T> {
  const response = await fetch('/api/relive', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (response.status === 401) throw new SignedOutError('Signed out of Swiggy');
  if (!response.ok) throw new Error(`Relive ${String(body.step)} failed (${response.status})`);
  return await response.json() as T;
}

const toMeal = (memory: OrderMemory): WantedMeal => ({
  category: memory.category === 'Instamart' ? 'Instamart' : 'Food',
  store: memory.restaurantOrStore,
  storeId: memory.storeId,
  items: memory.items.map(({ name, quantity, choice }) => ({ name, quantity, choice })),
});

export const liveRelive: ReliveSteps = {
  addresses: () => ask({ step: 'addresses' }),
  plan: (addressId, memory) => ask({ step: 'plan', addressId, meal: toMeal(memory) }),
  cart: (addressId, basket, replace) => ask({ step: 'cart', addressId, basket, replace }),
  place: options => ask({ step: 'place', ...options }),
  payment: (ref, finish) => ask({ step: 'payment', ref, finish }),
};

const ASKS_ABOUT_THE_PAST = /^\s*(what|when|where|which|who|how|did|do|show|find|remember)\b/i;
const ASKS_TO_ORDER = /^\s*((please|can|could|would|let|i|we|you|us|want|like|to)\s+)*(re-?order|order|relive|repeat|recreate|get|bring|send)\b|\b(again|once more)\b/i;

/** "Order what we had on Mom's birthday" asks for the meal. "What did we order?" only asks about it. */
export const wantsToRelive = (query: string) => !ASKS_ABOUT_THE_PAST.test(query) && ASKS_TO_ORDER.test(query);
