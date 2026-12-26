import React from 'react';
import { PlayScreen } from './PlayScreen';

export type Game = 'battle' | 'fly' | 'quiz' | 'party' | 'pile' | 'catch';

const GAMES: [Game, string, string][] = [
  ['battle', 'Dish battle', 'Two dishes, one survives. Order the winner.'],
  ['fly', 'Fly through your meals', 'Back through everything you have had.'],
  ['quiz', 'Remember this?', 'Name the meal before the dish is whole.'],
  ['party', 'Party', 'Your dishes dance. This one plays music.'],
  ['pile', 'Drop them all', 'Every meal in one pile.'],
  ['catch', 'Catch your meals', 'Stack the falling plates.'],
];

/** What each game needs before it is any fun. */
const LEAST: Partial<Record<Game, number>> = { battle: 2, quiz: 3 };

export const PlayView: React.FC<{ count: number; onPlay: (game: Game) => void; onClose: () => void }> = ({ count, onPlay, onClose }) => (
  <PlayScreen label="Play" onClose={onClose} className="play-list">
    <ul>
      {GAMES.map(([game, name, about]) => (
        <li key={game}>
          <button onClick={() => onPlay(game)} disabled={count < (LEAST[game] ?? 1)}>
            <b>{name}</b>
            <span>{count < (LEAST[game] ?? 1) ? `Needs ${LEAST[game] ?? 1} different meals.` : about}</span>
          </button>
        </li>
      ))}
    </ul>
  </PlayScreen>
);
