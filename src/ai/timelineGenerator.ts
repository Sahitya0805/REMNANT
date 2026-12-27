import type { OrderMemory } from '../types/memory';

export interface TimelineGroup {
  year: string;
  month: string;
  eventTitle?: string;
  memories: OrderMemory[];
}

export interface FoodWrappedStats {
  /** First and last order date, YYYY-MM-DD. */
  from: string;
  to: string;
  totalMemories: number;
  totalSpent: number;
  topStore: { name: string; count: number };
  topItem: { name: string; count: number };
  biggestOrder: OrderMemory;
}

export class TimelineGenerator {
  public static generateTimeline(memories: OrderMemory[]): TimelineGroup[] {
    const groupMap = new Map<string, OrderMemory[]>();

    const sorted = [...memories].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    sorted.forEach(mem => {
      const d = new Date(mem.date);
      const year = d.getFullYear().toString();
      const month = d.toLocaleString('default', { month: 'long' });
      const key = `${year}-${month}`;

      if (!groupMap.has(key)) {
        groupMap.set(key, []);
      }
      groupMap.get(key)!.push(mem);
    });

    const groups: TimelineGroup[] = [];
    groupMap.forEach((mems, key) => {
      const [year, month] = key.split('-');
      const eventTitle = mems.find(m => m.festivalOrEvent)?.festivalOrEvent;
      groups.push({
        year,
        month,
        eventTitle,
        memories: mems
      });
    });

    return groups;
  }

  /** Needs at least one memory. Every figure is counted from the memories passed in. */
  public static generateFoodWrapped(memories: OrderMemory[]): FoodWrappedStats {
    const dates = memories.map(m => m.date).sort();
    return {
      from: dates[0],
      to: dates[dates.length - 1],
      totalMemories: memories.length,
      totalSpent: memories.reduce((sum, m) => sum + m.totalAmount, 0),
      topStore: mostCommon(memories.map(m => m.restaurantOrStore)),
      topItem: mostCommon(memories.flatMap(m => [...new Set(m.items.filter(item => !item.isExtra).map(item => item.name))])),
      biggestOrder: memories.reduce((max, m) => (m.totalAmount > max.totalAmount ? m : max)),
    };
  }
}

function mostCommon(names: string[]): { name: string; count: number } {
  const counts = new Map<string, number>();
  names.forEach(name => counts.set(name, (counts.get(name) ?? 0) + 1));
  const [name, count] = [...counts].reduce((top, entry) => (entry[1] > top[1] ? entry : top), ['', 0]);
  return { name, count };
}
