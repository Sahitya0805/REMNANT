import React, { useState } from 'react';
import { VoiceButton } from './VoiceButton';

/** Finds a memory by what is typed or said. "Order..." opens it, ready to have again. */
export const AskBar: React.FC<{ onAsk: (query: string) => void; hasFocus?: boolean }> = ({ onAsk, hasFocus }) => {
  const [query, setQuery] = useState('');
  return (
    <form
      className="ask"
      onSubmit={event => {
        event.preventDefault();
        if (!query.trim()) return;
        onAsk(query);
        setQuery('');
      }}
    >
      <input value={query} onChange={event => setQuery(event.target.value)} autoFocus={hasFocus} aria-label="Ask for a memory" placeholder="Mom's birthday cake, but veg" enterKeyHint="search" />
      <VoiceButton onHeard={onAsk} />
      <button type="submit" disabled={!query.trim()} className="link">Find</button>
    </form>
  );
};
