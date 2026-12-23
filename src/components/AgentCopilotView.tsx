import React, { useEffect, useRef, useState } from 'react';
import type { OrderMemory, AgentChatMessage } from '../types/memory';
import { MemoryReasonerAgent } from '../ai/memoryReasoner';
import { readRequest } from '../ai/request';
import type { Remix } from '../types/relive';
import { longDate } from '../utils/dates';
import { VoiceButton } from './VoiceButton';
import { Send, RotateCcw } from 'lucide-react';

interface AgentCopilotViewProps {
  memories: OrderMemory[];
  onRelive: (mem: OrderMemory, remix?: Remix) => void;
  initialQuery?: string;
}

export const AgentCopilotView: React.FC<AgentCopilotViewProps> = ({
  memories,
  onRelive,
  initialQuery = ''
}) => {
  const [messages, setMessages] = useState<AgentChatMessage[]>([
    {
      id: 'welcome-recall',
      sender: 'agent',
      text: `What are you trying to remember?`,
      timestamp: 'NOW',
      suggestedActions: [...new Set(memories.map(mem => mem.festivalOrEvent || mem.restaurantOrStore))].slice(0, 4)
    }
  ]);
  // When several orders match, the changes asked for apply to whichever one is picked.
  const remixById = useRef(new Map<string, Remix>());
  const [inputText, setInputText] = useState('');

  const handleSendMessage = (textToSend?: string) => {
    const query = textToSend || inputText;
    if (!query.trim()) return;

    const userMsg: AgentChatMessage = {
      id: 'user-' + Date.now(),
      sender: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMsg]);
    setInputText('');
    const request = readRequest(query);
    const answer = MemoryReasonerAgent.processUserQuery(request.search, memories);
    setMessages(prev => [...prev, answer]);
    // Opening it only looks things up. Nothing is ordered until the bill is confirmed.
    if (answer.foundExactly && request.wantsToOrder) onRelive(answer.attachedMemories![0], request.remix);
    else if (request.wantsToOrder) remixById.current.set(answer.id, request.remix);
  };

  // Ask straight away when the question was typed or spoken on another screen.
  const hasAsked = useRef(false);
  useEffect(() => {
    if (!initialQuery || hasAsked.current) return;
    hasAsked.current = true;
    handleSendMessage(initialQuery);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="max-w-4xl mx-auto px-6 lg:px-12 py-12 space-y-8">
      
      <div className="border-b border-[var(--border-color)] pb-4">
        <h2 className="text-2xl font-extrabold text-[var(--text-primary)]">
          Recall
        </h2>
        <p className="text-base font-mono-meta text-[var(--text-secondary)] mt-1">
          Search your orders, or say "order what we had on Mom's birthday"
        </p>
      </div>

      {/* Messages Stage */}
      <div className="editorial-card p-6 min-h-[500px] flex flex-col justify-between space-y-6">
        
        <div className="space-y-6 overflow-y-auto max-h-[560px] pr-2">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-3 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div className={`max-w-md space-y-3 ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}>
                
                <div className={`p-5 rounded-2xl text-base leading-relaxed ${
                  msg.sender === 'user'
                    ? 'bg-[var(--accent-color)] text-[var(--on-accent)] font-medium shadow-sm'
                    : 'bg-[var(--bg-primary)] border border-[var(--border-color)] text-[var(--text-primary)]'
                }`}>
                  <p className="whitespace-pre-line leading-relaxed font-sans">{msg.text}</p>
                </div>

                {/* Attached Memory Card */}
                {msg.attachedMemories && msg.attachedMemories.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {msg.attachedMemories.map((mem) => (
                      <div key={mem.id} className="editorial-card p-4 space-y-2">
                        <div className="flex items-center justify-between text-base font-mono-meta text-[var(--text-secondary)]">
                          <span>{mem.title}</span>
                          <span>₹{mem.totalAmount}</span>
                        </div>
                        <p className="text-base font-bold text-[var(--text-primary)]">{mem.restaurantOrStore}</p>
                        <div className="flex items-center justify-between pt-2 border-t border-[var(--border-color)]">
                          <span className="text-base font-mono-meta text-[var(--accent-text)]">{longDate(mem.date)}</span>
                          <button
                            onClick={() => onRelive(mem, remixById.current.get(msg.id))}
                            className="px-3 py-1 bg-[var(--accent-color)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-medium rounded-xl text-base flex items-center gap-1 transition-all"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Have it again</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Suggested Action Chips */}
                {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {msg.suggestedActions.map((action, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleSendMessage(action)}
                        className="text-base font-mono-meta bg-[var(--bg-primary)] hover:border-[var(--accent-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-3 py-1.5 rounded-xl border border-[var(--border-color)] transition-all"
                      >
                        {action}
                      </button>
                    ))}
                  </div>
                )}

              </div>
            </div>
          ))}

        </div>

        {/* Input Field */}
        <div className="pt-3 border-t border-[var(--border-color)]">
          <div className="underline-search relative flex items-center py-2">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
              placeholder="Mom's birthday cake, but veg"
              className="w-full bg-transparent text-[var(--text-primary)] font-sans text-base placeholder-[var(--text-secondary)] outline-none"
            />
            <VoiceButton onHeard={handleSendMessage} />
            <button
              aria-label="Send"
              onClick={() => handleSendMessage()}
              disabled={!inputText.trim()}
              className="p-2 text-[var(--accent-text)] hover:text-[var(--accent-text)] transition-colors disabled:opacity-40"
            >
              <Send className="w-5 h-5" />
            </button>
          </div>
        </div>

      </div>

    </div>
  );
};
