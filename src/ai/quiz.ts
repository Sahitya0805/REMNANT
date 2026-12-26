import type { OrderMemory } from '../types/memory';
import { monthYear } from '../utils/dates';
import { shuffled } from '../utils/shuffled';

export interface Question {
  memory: OrderMemory;
  ask: string;
  answer: string;
  options: string[];
}

const OPTIONS = 3;

interface Kind { ask: (memory: OrderMemory) => string; answer: (memory: OrderMemory) => string; fits?: (memory: OrderMemory) => boolean }

const KINDS: Kind[] = [
  { ask: () => 'What is it?', answer: memory => memory.items[0]?.name ?? memory.title, fits: memory => memory.category !== 'Dineout' },
  { ask: memory => (memory.category === 'Dineout' ? 'Where did you have it?' : 'Where was it from?'), answer: memory => memory.restaurantOrStore },
  { ask: () => 'When did you have it?', answer: memory => monthYear(memory.date) },
];

/** Questions about the person's own meals. The wrong answers are true of their other meals. */
export function makeQuiz(memories: OrderMemory[], count = 6): Question[] {
  const answersTo = ({ answer, fits = () => true }: Kind) => new Set(memories.filter(fits).map(answer));
  const kinds = KINDS.filter(kind => answersTo(kind).size >= OPTIONS);
  if (!kinds.length) return [];
  return shuffled(memories).slice(0, count).flatMap((memory, i) => {
    const fitting = kinds.filter(({ fits }) => !fits || fits(memory));
    if (!fitting.length) return [];
    const kind = fitting[i % fitting.length];
    const { ask, answer } = kind;
    const right = answer(memory);
    const others = shuffled([...answersTo(kind)].filter(other => other !== right));
    return [{ memory, ask: ask(memory), answer: right, options: shuffled([right, ...others.slice(0, OPTIONS - 1)]) }];
  });
}
