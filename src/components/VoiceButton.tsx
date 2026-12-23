import React, { useEffect, useRef, useState } from 'react';
import { Mic } from 'lucide-react';

/** The parts of the browser's speech recognition that are used here. TypeScript has no built-in type for it. */
interface Recognition {
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}

const browser = window as unknown as Record<string, (new () => Recognition) | undefined>;
const SpeechRecognition = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;

const PROBLEMS: Record<string, string> = {
  'not-allowed': 'The microphone is blocked. Allow it in your browser settings, or type instead.',
  'no-speech': "I didn't hear anything. Try again, or type instead.",
};

/** Turns speech into text. Hidden in browsers that can't do it. */
export const VoiceButton: React.FC<{ onHeard: (text: string) => void }> = ({ onHeard }) => {
  const [isListening, setIsListening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);

  useEffect(() => () => recognition.current?.abort(), []);

  if (!SpeechRecognition) return null;

  const listen = () => {
    if (isListening) {
      recognition.current?.abort();
      return;
    }
    const session = new SpeechRecognition();
    recognition.current = session;
    session.lang = 'en-IN';
    session.onresult = event => {
      const heard = event.results[0]?.[0]?.transcript.trim();
      if (heard) onHeard(heard);
    };
    session.onerror = ({ error }) => {
      if (error !== 'aborted') setProblem(PROBLEMS[error] ?? "Voice isn't working right now. Please type instead.");
    };
    session.onend = () => setIsListening(false);
    setProblem(null);
    setIsListening(true);
    session.start();
  };

  return (
    <>
      <button
        type="button"
        onClick={listen}
        aria-pressed={isListening}
        aria-label={isListening ? 'Stop listening' : 'Speak'}
        className={`p-2 rounded-full text-[var(--accent-text)] hover:text-[var(--accent-text)] ${isListening ? 'bg-[var(--accent-color)]/20 animate-pulse' : ''}`}
      >
        <Mic className="w-5 h-5" />
      </button>
      {(isListening || problem) && (
        <span role="status" className="absolute bottom-full left-0 mb-2 px-3 pt-2 pb-1.5 rounded-lg bg-[#f7f3e8] text-[#10231e] text-base">
          {isListening ? "Listening… Your browser's speech service turns this into text." : problem}
        </span>
      )}
    </>
  );
};
