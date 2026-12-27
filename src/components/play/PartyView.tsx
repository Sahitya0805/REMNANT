import React, { useEffect, useMemo, useRef, useState } from 'react';
import { dishFor } from '../../stage/dishFor';
import type { DishStage } from '../../stage/dishStage';
import { startParty } from '../../stage/party';
import type { OrderMemory } from '../../types/memory';
import { headingFor } from '../../utils/heading';
import { photosOf } from '../../utils/photo';
import { shuffled } from '../../utils/shuffled';
import { PlayScreen } from './PlayScreen';
import { PlayStage } from './PlayStage';

const BEATS_EACH = 8;

/** The dishes bounce on every beat and change every two bars. A tap adds a burst. */
export const PartyView: React.FC<{ memories: OrderMemory[]; onClose: () => void }> = ({ memories, onClose }) => {
  const [meals] = useState(() => shuffled(memories));
  const [beat, setBeat] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const stage = useRef<DishStage | null>(null);
  const party = useRef<ReturnType<typeof startParty> | null>(null);
  const items = useMemo(() => meals.map(memory => ({ dish: dishFor(memory), ...photosOf(memory) })), [meals]);

  useEffect(() => {
    party.current = startParty(count => {
      setBeat(count);
      // The first beat of each dish belongs to its entrance.
      if (count % BEATS_EACH > 1) stage.current?.beat(count % 2 ? 0.8 : 0.5, count % BEATS_EACH === 4 ? 26 : 0);
      stage.current?.setApart(count % BEATS_EACH === 6 ? 0.5 : null);
    });
    return () => party.current?.stop();
  }, []);

  useEffect(() => { party.current?.setMuted(isMuted); }, [isMuted]);

  // There and back again, because the next dish in line is the smoothest change.
  const turn = Math.floor(beat / BEATS_EACH) % Math.max(1, meals.length * 2 - 2);
  const index = turn < meals.length ? turn : meals.length * 2 - 2 - turn;
  const { title } = headingFor(meals[index]);
  return (
    <PlayScreen label="Party" onClose={onClose} actions={<button onClick={() => setIsMuted(!isMuted)} aria-pressed={isMuted}>{isMuted ? 'Unmute' : 'Mute'}</button>}>
      <div className="party-floor" onPointerDown={() => stage.current?.beat(1.2, 22)}>
        <PlayStage items={items} index={index} onReady={ready => { stage.current = ready; ready?.setRoom(110); }} />
      </div>
      <h1 className="party-words" aria-label={title}>
        {title.split(' ').map((word, w) => (
          <React.Fragment key={`${title}${w}`}>
            <span aria-hidden="true" className="party-word">
              {[...word].map((letter, l) => <span key={`${l}-${(l + w) % 2 === beat % 2 ? beat : 'rest'}`} className={(l + w) % 2 === beat % 2 ? 'is-up' : ''}>{letter}</span>)}
            </span>{' '}
          </React.Fragment>
        ))}
      </h1>
    </PlayScreen>
  );
};
