import type { OrderMemory, AgentChatMessage } from '../types/memory';
import { searchWords, SemanticSearchEngine } from './semanticSearch';

export class MemoryReasonerAgent {
  /** Answers only from the orders it is given, and says so when nothing matches. */
  public static processUserQuery(prompt: string, memories: OrderMemory[]): AgentChatMessage {
    const results = SemanticSearchEngine.search(prompt, memories);
    const best = results[0];
    // Keep only orders that match as well as the best one, so weaker matches don't pad the answer.
    const matches = results.filter(result => result.similarityScore === best.similarityScore).slice(0, 3);

    let text: string;
    if (!best) {
      text = memories.length === 0
        ? 'There are no orders to search yet.'
        : `I couldn't find an order matching "${prompt}". Try a dish, a restaurant, a month or "late night".`;
    } else {
      const { memory } = best;
      const intro = best.similarityScore === 1
        ? 'I found something.'
        : `Nothing matches all of that. This is the closest, matching "${best.matchedWords.join(' ')}".`;
      const when = [memory.date, memory.time].filter(Boolean).join('\n');
      text = `${intro}\n\n${when}\n${memory.restaurantOrStore}\n\n"${memory.notes || memory.storyNarrative}"`;
    }

    return {
      id: 'msg-' + Math.random().toString(36).slice(2, 11),
      sender: 'agent',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      attachedMemories: matches.map(result => result.memory),
      foundExactly: matches.length === 1 && searchWords(prompt).length > 0 && best.similarityScore === 1,
    };
  }
}
