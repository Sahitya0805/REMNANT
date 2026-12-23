import type { OrderMemory } from '../types/memory';

export interface SearchResult {
  memory: OrderMemory;
  similarityScore: number;
  matchReason: string;
  matchedWords: string[];
}

export const NOT_RECORDED = 'Not recorded';

const STOP_WORDS = new Set(
  ('a about after all an and any are at before by did do during eat ate find food for from get got had have i in is it last me my of on or ' +
  'order ordered orders our remember show some swiggy that the then there these this those time to was we were what when where which while who with you your ' +
  'again bring can could let like make more once please recreate relive reorder repeat same send us want would ' +
  'bhejo dobara ka ke ki ko mangao mangvao mangwao phir se wala wale wali')
    .split(' ')
);

/** Different words for the same person or day, so "mummy ka janamdin" finds "Mom's birthday". */
const SAME_MEANING: Record<string, string> = {
  mummy: 'mom', mum: 'mom', maa: 'mom', mother: 'mom', papa: 'dad', father: 'dad', janamdin: 'birthday', bday: 'birthday',
};

const toWords = (text: string) =>
  text.toLowerCase().replace(/['’]s\b/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(word => SAME_MEANING[word] ?? word);

/** Whole words, or a shared start for words of 4+ letters ("rain" finds "rainy", "dosas" finds "dosa"). */
const sameWord = (a: string, b: string) =>
  a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));

const hourOf = (memory: OrderMemory) => (/^\d{2}:/.test(memory.time) ? Number(memory.time.slice(0, 2)) : null);

export const isLateNight = (memory: OrderMemory) => {
  const hour = hourOf(memory);
  return hour !== null && (hour >= 22 || hour < 4);
};

export const isMorning = (memory: OrderMemory) => {
  const hour = hourOf(memory);
  return hour !== null && hour >= 5 && hour < 11;
};

/** Parses YYYY-MM-DD as a local calendar day, so the weekday and month don't shift with the time zone. */
export const orderDay = (memory: OrderMemory): Date | null => {
  const day = new Date(`${memory.date}T12:00:00`);
  return Number.isNaN(day.getTime()) ? null : day;
};

function wordsOf(memory: OrderMemory): string[] {
  const day = orderDay(memory);
  return toWords([
    memory.title,
    memory.restaurantOrStore,
    memory.category,
    memory.festivalOrEvent ?? '',
    memory.notes ?? '',
    ...memory.companions,
    ...[memory.mood, memory.weather, memory.location].filter(value => value !== NOT_RECORDED),
    memory.storyNarrative,
    ...memory.items.map(item => item.name),
    ...memory.vectorTags,
    isLateNight(memory) ? 'late night' : '',
    isMorning(memory) ? 'morning breakfast' : '',
    day ? day.toLocaleDateString('en-US', { weekday: 'long', month: 'long', year: 'numeric' }) : '',
  ].join(' '));
}

/** The words of a query worth matching, without filler words and quantities such as the 2 in "2 dosas". */
export const searchWords = (query: string) =>
  [...new Set(toWords(query).filter(word => !STOP_WORDS.has(word) && !/^\d$/.test(word)))];

export class SemanticSearchEngine {
  /** Returns only orders that contain at least one of the query's words, best match first. */
  public static search(query: string, memories: OrderMemory[]): SearchResult[] {
    if (!query.trim()) {
      return memories.map(memory => ({
        memory,
        similarityScore: 1,
        matchReason: 'Recent order history',
        matchedWords: [],
      }));
    }

    const wanted = searchWords(query);
    return memories
      .map(memory => {
        const words = wordsOf(memory);
        const matchedWords = wanted.filter(word => words.some(other => sameWord(word, other)));
        return {
          memory,
          similarityScore: wanted.length ? matchedWords.length / wanted.length : 0,
          matchReason: `Matched ${matchedWords.join(', ')}`,
          matchedWords,
        };
      })
      .filter(result => result.matchedWords.length > 0)
      .sort((a, b) => b.similarityScore - a.similarityScore);
  }
}
