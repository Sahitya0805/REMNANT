import type { OrderMemory, OrderCategory } from '../types/memory';
import { NOT_RECORDED } from './semanticSearch';

export interface RawOrderInput {
  title: string;
  restaurantOrStore: string;
  category: OrderCategory;
  items: { name: string; price: number; quantity: number }[];
  /** YYYY-MM-DD */
  date: string;
  userMood?: string;
  userWeather?: string;
}

export class MemoryExtractor {
  /** Builds a memory from what the user typed. Anything they left out stays "Not recorded". */
  public static extractMemory(raw: RawOrderInput): OrderMemory {
    const totalAmount = raw.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const itemNames = raw.items.map(item => item.name);

    return {
      id: 'mem-' + Math.random().toString(36).slice(2, 11),
      title: raw.title,
      restaurantOrStore: raw.restaurantOrStore,
      category: raw.category,
      date: raw.date,
      time: '',
      totalAmount,
      items: raw.items,
      mood: raw.userMood?.trim() || NOT_RECORDED,
      weather: raw.userWeather?.trim() || NOT_RECORDED,
      location: NOT_RECORDED,
      companions: [],
      budgetTier: totalAmount < 350 ? 'Budget' : totalAmount < 1000 ? 'Moderate' : 'Premium',
      rating: 0,
      storyNarrative: `${raw.title}. ${itemNames.join(', ')} from ${raw.restaurantOrStore}.`,
      vectorTags: [raw.restaurantOrStore, raw.category, ...itemNames].map(tag => tag.toLowerCase()),
    };
  }
}
