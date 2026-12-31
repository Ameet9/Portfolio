import { useState } from 'react';
import Inline from './Inline';
import { button, card, muted } from './ui';

export default function Flashcards({ cards }: { cards: [string, string][] }) {
  const [order, setOrder] = useState(() => cards.map((_, i) => i));
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const [term, definition] = cards[order[index]];

  const go = (next: number) => {
    setIndex((next + cards.length) % cards.length);
    setOpen(false);
  };

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={`${card} w-full min-h-44 p-6 text-center cursor-pointer hover:border-blue-500 flex flex-col items-center justify-center gap-2`}
        aria-live="polite"
      >
        <span className={open ? `text-sm ${muted}` : 'text-xl font-semibold'}>
          <Inline text={term} />
        </span>
        {open ? (
          <span className="text-lg">
            <Inline text={definition} />
          </span>
        ) : (
          <span className={`text-sm ${muted}`}>Select to see the meaning</span>
        )}
      </button>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={button} onClick={() => go(index - 1)}>
          Previous
        </button>
        <button type="button" className={button} onClick={() => go(index + 1)}>
          Next
        </button>
        <button
          type="button"
          className={button}
          onClick={() => {
            const next = [...order];
            for (let i = next.length - 1; i > 0; i--) {
              const j = Math.floor(Math.random() * (i + 1));
              [next[i], next[j]] = [next[j], next[i]];
            }
            setOrder(next);
            setIndex(0);
            setOpen(false);
          }}
        >
          Shuffle
        </button>
        <span className={`text-sm ${muted}`}>
          Card {index + 1} of {cards.length}
        </span>
      </div>
    </div>
  );
}
