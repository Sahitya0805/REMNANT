import React, { useEffect, useMemo, useRef, useState } from 'react';
import { makeQuiz } from '../../ai/quiz';
import { dishFor } from '../../stage/dishFor';
import type { DishStage } from '../../stage/dishStage';
import { Sound } from '../../stage/sound';
import type { OrderMemory } from '../../types/memory';
import { photosOf } from '../../utils/photo';
import { PlayScreen } from './PlayScreen';
import { PlayStage } from './PlayStage';

const WHOLE_AFTER_MS = 9000;
const NEXT_AFTER_MS = 1900;
const LEAST_POINTS = 20;

/** The dish starts in pieces and slowly comes together. The sooner the answer, the more it is worth. */
export const QuizView: React.FC<{ memories: OrderMemory[]; onClose: () => void }> = ({ memories, onClose }) => {
  const [questions, setQuestions] = useState(() => makeQuiz(memories));
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [points, setPoints] = useState(0);
  const [won, setWon] = useState(0);
  const stage = useRef<DishStage | null>(null);
  const startedAt = useRef(0);
  const question = questions[at] as (typeof questions)[number] | undefined;
  const items = useMemo(() => questions.map(({ memory }) => ({ dish: dishFor(memory), ...photosOf(memory) })), [questions]);

  // It comes together while the question is open, and at once when it is answered.
  useEffect(() => {
    if (!question || picked !== null) {
      stage.current?.setApart(null);
      return;
    }
    startedAt.current = performance.now();
    const pull = () => stage.current?.setApart(Math.max(0, 1 - (performance.now() - startedAt.current) / WHOLE_AFTER_MS) ** 0.8);
    pull();
    const timer = setInterval(pull, 60);
    return () => clearInterval(timer);
  }, [question, picked]);

  useEffect(() => {
    if (picked === null) return;
    const timer = setTimeout(() => {
      setPicked(null);
      setAt(now => now + 1);
    }, NEXT_AFTER_MS);
    return () => clearTimeout(timer);
  }, [picked]);

  const answer = (option: string) => {
    if (!question || picked !== null) return;
    const left = Math.max(0, 1 - (performance.now() - startedAt.current) / WHOLE_AFTER_MS);
    const isRight = option === question.answer;
    const worth = isRight ? Math.max(LEAST_POINTS, Math.round(left * 10) * 10) : 0;
    setPicked(option);
    setWon(worth);
    setPoints(total => total + worth);
    if (isRight) {
      stage.current?.beat(1.2, 40);
      Sound.cheer();
    } else Sound.smash();
  };

  const again = () => {
    setQuestions(makeQuiz(memories));
    setPoints(0);
    setAt(0);
  };

  const most = questions.length * 100;
  return (
    <PlayScreen label="Remember this?" onClose={onClose}>
      <PlayStage items={items} index={Math.min(at, items.length - 1)} onReady={ready => { stage.current = ready; ready?.setRoom(200, 140); }} />
      <div className={`play-words quiz-words ${question ? '' : 'is-end'}`} aria-live="polite">
        {question ? (
          <>
            <p>{at + 1} of {questions.length}, {points} points</p>
            <h1>{picked === null ? question.ask : won ? `+${won}` : `It's ${question.answer}`}</h1>
          </>
        ) : (
          <>
            <h1>{points} points</h1>
            <p>{points > most * 0.7 ? 'You never forget a meal.' : points > most * 0.35 ? 'You remember the good ones.' : 'Time to have them all again.'} The most you could get was {most}.</p>
            <button onClick={again} className="line-action is-inline" autoFocus>Play again</button>
          </>
        )}
      </div>
      {question && (
        <div className="quiz-options">
          {question.options.map(option => (
            <button key={option} onClick={() => answer(option)} disabled={picked !== null} className={picked === null ? '' : option === question.answer ? 'is-right' : option === picked ? 'is-wrong' : 'is-out'}>
              {option}
            </button>
          ))}
        </div>
      )}
    </PlayScreen>
  );
};
