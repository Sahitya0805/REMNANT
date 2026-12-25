import type { OrderMemory } from '../types/memory';

/** How many hours apart two times of day are, going round midnight. */
const hoursApart = (a: number, b: number) => Math.min(Math.abs(a - b), 24 - Math.abs(a - b));

/** Picks something to have now: a meal once ordered around this time of day if there is one, or else any. */
export function pickForNow(memories: OrderMemory[], notThis?: OrderMemory, now = new Date(), random = Math.random): OrderMemory | undefined {
  const others = memories.filter(memory => memory !== notThis && memory.category !== 'Dineout');
  const aroundNow = others.filter(memory => /^\d\d:/.test(memory.time) && hoursApart(Number(memory.time.slice(0, 2)), now.getHours()) <= 2);
  const from = aroundNow.length ? aroundNow : others;
  return from[Math.floor(random() * from.length)];
}
