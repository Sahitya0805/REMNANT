import React, { useEffect, useRef, useState } from 'react';
import { MemoryReasonerAgent } from '../ai/memoryReasoner';
import { readRequest } from '../ai/request';
import type { AgentChatMessage, OrderMemory } from '../types/memory';
import type { Remix } from '../types/relive';
import { AskBar } from './AskBar';
import { MemoryRow } from './MemoryRow';

interface RecallViewProps {
  memories: OrderMemory[];
  /** Asked straight away. Typed or spoken on another screen. */
  firstQuery: string;
  onShow: (memory: OrderMemory) => void;
  onRelive: (memory: OrderMemory, remix?: Remix) => void;
  onTable: (memory: OrderMemory) => void;
}

/** The answer to a search, and the way to ask again. */
export const RecallView: React.FC<RecallViewProps> = ({ memories, firstQuery, onShow, onRelive, onTable }) => {
  const [asked, setAsked] = useState('');
  const [answer, setAnswer] = useState<AgentChatMessage | null>(null);
  // When several orders match, the changes asked for apply to whichever one is picked.
  const [remix, setRemix] = useState<Remix | undefined>();

  const [forTable, setForTable] = useState(false);

  const ask = (query: string) => {
    const request = readRequest(query);
    const found = MemoryReasonerAgent.processUserQuery(request.search, request.wantsTable ? memories.filter(memory => memory.category !== 'Instamart') : memories);
    setAsked(query);
    setAnswer(found);
    setRemix(request.wantsToOrder ? request.remix : undefined);
    setForTable(request.wantsTable);
    // Opening it only looks things up. Nothing is ordered until the bill is confirmed.
    if (found.foundExactly && request.wantsToOrder) onRelive(found.attachedMemories![0], request.remix);
    if (found.foundExactly && request.wantsTable) onTable(found.attachedMemories![0]);
  };

  const hasAsked = useRef(false);
  useEffect(() => {
    if (!firstQuery || hasAsked.current) return;
    hasAsked.current = true;
    ask(firstQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const matches = answer?.attachedMemories ?? [];
  return (
    <div className="page">
      <AskBar onAsk={ask} hasFocus={!firstQuery} />
      {answer && (
        <section aria-live="polite" className="space-y-6">
          <h1>{asked}</h1>
          <p>{matches.length === 0 || !answer.text.startsWith('I found') ? answer.text.split('\n')[0] : matches[0].notes || matches[0].storyNarrative}</p>
          <ul>{matches.map(memory => <MemoryRow key={memory.id} memory={memory} forTable={forTable} onShow={onShow} onRelive={picked => (forTable ? onTable(picked) : onRelive(picked, remix))} />)}</ul>
        </section>
      )}
    </div>
  );
};
