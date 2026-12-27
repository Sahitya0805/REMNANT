import type { OrderMemory } from '../types/memory';
import type { AddressOption, Basket, CartResult, PaymentChoice, PaymentRef, PaymentResult, PlaceResult, RelivePlan, Remix, TrackResult, WantedMeal } from '../types/relive';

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
  plan(addressId: string, memory: OrderMemory, remix: Remix): Promise<RelivePlan>;
  cart(addressId: string, basket: Basket, replace: boolean, filled?: Basket): Promise<CartResult>;
  place(options: PlaceOptions): Promise<PlaceResult>;
  payment(ref: PaymentRef, finish: boolean): Promise<PaymentResult>;
  track(orderId: string): Promise<TrackResult>;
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

const toMeal = (memory: OrderMemory, { vegOnly, times = 1 }: Remix): WantedMeal => ({
  category: memory.category === 'Instamart' ? 'Instamart' : 'Food',
  store: memory.restaurantOrStore,
  storeId: memory.storeId,
  items: memory.items.filter(item => !item.isExtra).map(({ name, quantity, choice }) => ({ name, quantity: Math.min(quantity * times, 50), choice })),
  vegOnly,
});

export const liveRelive: ReliveSteps = {
  addresses: () => ask({ step: 'addresses' }),
  plan: (addressId, memory, remix) => ask({ step: 'plan', addressId, meal: toMeal(memory, remix) }),
  cart: (addressId, basket, replace, filled) => ask({ step: 'cart', addressId, basket, replace, filled }),
  place: options => ask({ step: 'place', ...options }),
  payment: (ref, finish) => ask({ step: 'payment', ref, finish }),
  track: orderId => ask({ step: 'track', orderId }),
};
