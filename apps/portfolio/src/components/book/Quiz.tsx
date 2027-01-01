import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Question } from '../../data/book/types';
import { lessonKey } from '../../data/book/define';
import { useProgressStore } from '../../hooks/useBookProgress';
import { useCourse } from '../../hooks/useCourse';
import {
  initialAnswer,
  isAnswered,
  isCorrect,
  shuffledIndexes,
  solution,
  type Answer,
} from './quizLogic';
import Inline from './Inline';
import { button, card, input, link, muted, primaryButton } from './ui';

const typeNames: Record<Question['t'], string> = {
  mcq: 'Multiple choice',
  scenario: 'Scenario',
  tf: 'True or false',
  blank: 'Fill in the blank',
  match: 'Match the pairs',
  order: 'Put in order',
};

export default function Quiz({
  chapterId,
  questions,
}: {
  chapterId: string;
  questions: Question[];
}) {
  const { findLesson } = useCourse();
  const { saveQuiz } = useProgressStore();
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<Answer>(() => initialAnswer(questions[0]));
  const [checked, setChecked] = useState(false);
  const [results, setResults] = useState<boolean[]>([]);

  const question = questions[index];

  const restart = () => {
    setIndex(0);
    setAnswer(initialAnswer(questions[0]));
    setChecked(false);
    setResults([]);
  };

  if (index >= questions.length) {
    const score = results.filter(Boolean).length;
    const wrong = questions.filter((_, i) => !results[i]);
    return (
      <div className={`${card} p-5 space-y-4`}>
        <p className="text-2xl font-bold" role="status">
          {score} of {questions.length} correct
        </p>
        {wrong.length ? (
          <div>
            <p className="font-medium">Review these questions:</p>
            <ul className="mt-2 space-y-3 text-sm">
              {wrong.map((q) => {
                const lesson = findLesson(lessonKey(chapterId, q.lesson));
                return (
                  <li key={q.q}>
                    <Inline text={q.q} />
                    <span className="block">
                      Answer:{' '}
                      <strong>
                        <Inline text={solution(q)} />
                      </strong>
                    </span>
                    {lesson && (
                      <Link className={link} to={lesson.path}>
                        Read: {lesson.title}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <p>All correct. Your score is saved.</p>
        )}
        <button type="button" className={primaryButton} onClick={restart}>
          Try again
        </button>
      </div>
    );
  }

  const correct = checked && isCorrect(question, answer);

  const check = () => {
    setChecked(true);
    setResults([...results, isCorrect(question, answer)]);
  };

  const next = () => {
    const following = index + 1;
    if (following === questions.length)
      saveQuiz(
        chapterId,
        questions.map((q, i) => ({ lesson: q.lesson, correct: results[i] })),
      );
    else setAnswer(initialAnswer(questions[following]));
    setIndex(following);
    setChecked(false);
  };

  return (
    <div className={`${card} p-5`}>
      <p className={`text-sm ${muted}`}>
        Question {index + 1} of {questions.length} · {typeNames[question.t]}
      </p>
      <p className="font-medium text-lg mt-1 mb-4">
        <Inline text={question.q} />
      </p>

      <Field question={question} answer={answer} onAnswer={setAnswer} locked={checked} />

      <div className="mt-5" aria-live="polite">
        {checked && (
          <div
            className={`rounded-lg border-l-4 p-3 text-sm mb-4 ${
              correct
                ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50'
                : 'border-red-500 bg-red-50 dark:bg-red-950/50'
            }`}
          >
            <p className="font-semibold">
              <Inline text={correct ? 'Correct' : `Not quite. Answer: ${solution(question)}`} />
            </p>
            <p>
              <Inline text={question.why} />
            </p>
          </div>
        )}
      </div>
      {checked ? (
        <button type="button" className={primaryButton} onClick={next}>
          {index + 1 === questions.length ? 'See result' : 'Next question'}
        </button>
      ) : (
        <button
          type="button"
          className={primaryButton}
          disabled={!isAnswered(question, answer)}
          onClick={check}
        >
          Check answer
        </button>
      )}
    </div>
  );
}

interface FieldProps {
  question: Question;
  answer: Answer;
  onAnswer: (answer: Answer) => void;
  locked: boolean;
}

function Field({ question, answer, onAnswer, locked }: FieldProps) {
  if (question.t === 'mcq' || question.t === 'scenario' || question.t === 'tf') {
    const options: [string, number | boolean][] =
      question.t === 'tf'
        ? [
            ['True', true],
            ['False', false],
          ]
        : question.o.map((text, i) => [text, i]);
    return (
      <div className="space-y-2" role="group" aria-label="Answers">
        {options.map(([text, value]) => {
          const chosen = answer === value;
          const right = locked && question.a === value;
          const tone = right
            ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50'
            : locked && chosen
              ? 'border-red-500 bg-red-50 dark:bg-red-950/50'
              : chosen
                ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50'
                : 'border-gray-300 dark:border-gray-700';
          return (
            <button
              key={text}
              type="button"
              aria-pressed={chosen}
              disabled={locked}
              onClick={() => onAnswer(value)}
              className={`block w-full text-left px-4 py-2.5 rounded-lg border-2 text-sm enabled:cursor-pointer enabled:hover:border-blue-500 ${tone}`}
            >
              <Inline text={text} />
            </button>
          );
        })}
      </div>
    );
  }

  if (question.t === 'blank')
    return (
      <input
        aria-label="Your answer"
        value={typeof answer === 'string' ? answer : ''}
        disabled={locked}
        onChange={(e) => onAnswer(e.target.value)}
        className={`${input} w-full max-w-sm`}
      />
    );

  if (question.t === 'match')
    return <MatchField question={question} answer={answer} onAnswer={onAnswer} locked={locked} />;
  return <OrderField question={question} answer={answer} onAnswer={onAnswer} locked={locked} />;
}

/** Drag a card onto a row, or select the card and then the row. */
function MatchField({ question, answer, onAnswer, locked }: FieldProps) {
  const [held, setHeld] = useState<number | null>(null);
  if (question.t !== 'match') return null;
  const chosen = answer as (number | null)[];
  const cards = shuffledIndexes(question.pairs.length, question.q).filter(
    (i) => !chosen.includes(i),
  );

  const put = (row: number, item: number | null) => {
    if (locked) return;
    onAnswer(chosen.map((c, i) => (i === row ? item : c === item ? null : c)));
    setHeld(null);
  };

  return (
    <div className="space-y-4">
      <p className={`text-sm ${muted}`}>Drag a card to its row, or select a card and then a row.</p>
      <div className="flex flex-wrap gap-2 min-h-11">
        {cards.map((i) => (
          <button
            key={i}
            type="button"
            draggable={!locked}
            aria-pressed={held === i}
            onDragStart={(e) => {
              e.dataTransfer.setData('text/plain', String(i));
              setHeld(i);
            }}
            onDragEnd={() => setHeld(null)}
            onClick={() => setHeld(held === i ? null : i)}
            className={`px-3 py-2 rounded-lg border-2 text-sm cursor-grab ${
              held === i
                ? 'border-blue-600 bg-blue-50 dark:bg-blue-950'
                : 'border-gray-300 dark:border-gray-700'
            }`}
          >
            <Inline text={question.pairs[i][1]} />
          </button>
        ))}
      </div>
      <ul className="space-y-2">
        {question.pairs.map(([left, right], row) => {
          const item = chosen[row];
          const good = item !== null && question.pairs[item][1] === right;
          return (
            <li key={left} className="grid sm:grid-cols-2 gap-1 sm:gap-3 items-center text-sm">
              <span className="font-medium">
                <Inline text={left} />
              </span>
              <button
                type="button"
                disabled={locked}
                aria-label={`${left}: ${item === null ? 'empty' : question.pairs[item][1]}`}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const dropped = Number(e.dataTransfer.getData('text/plain'));
                  if (question.pairs[dropped]) put(row, dropped);
                }}
                onClick={() => put(row, held)}
                className={`min-h-11 px-3 py-2 rounded-lg border-2 text-left enabled:cursor-pointer ${
                  locked
                    ? good
                      ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50'
                      : 'border-red-500 bg-red-50 dark:bg-red-950/50'
                    : item === null
                      ? 'border-dashed border-gray-400'
                      : 'border-blue-600 bg-blue-50 dark:bg-blue-950/50'
                }`}
              >
                {item === null ? (
                  <span className={muted}>Drop here</span>
                ) : (
                  <Inline text={question.pairs[item][1]} />
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Drag rows, or move them with the buttons. */
function OrderField({ question, answer, onAnswer, locked }: FieldProps) {
  const [dragged, setDragged] = useState<number | null>(null);
  if (question.t !== 'order') return null;
  const order = answer as number[];

  const move = (from: number, to: number) => {
    if (locked || to < 0 || to >= order.length || from === to) return;
    const next = [...order];
    next.splice(to, 0, ...next.splice(from, 1));
    onAnswer(next);
  };

  return (
    <div className="space-y-2">
      <p className={`text-sm ${muted}`}>Drag the rows, or use the arrows.</p>
      <ol className="space-y-2">
        {order.map((item, i) => (
          <li
            key={item}
            draggable={!locked}
            onDragStart={(e) => {
              e.dataTransfer.setData('text/plain', String(i));
              setDragged(i);
            }}
            onDragEnd={() => setDragged(null)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (dragged !== null) move(dragged, i);
              setDragged(null);
            }}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border-2 text-sm ${
              locked
                ? item === i
                  ? 'border-emerald-600'
                  : 'border-red-500'
                : dragged === i
                  ? 'border-blue-600 opacity-60'
                  : 'border-gray-300 dark:border-gray-700 cursor-grab'
            }`}
          >
            <span className={`w-5 ${muted}`}>{i + 1}.</span>
            <span className="flex-1">
              <Inline text={question.items[item]} />
            </span>
            <button
              type="button"
              className={button}
              disabled={locked || i === 0}
              aria-label={`Move up: ${question.items[item]}`}
              onClick={() => move(i, i - 1)}
            >
              ↑
            </button>
            <button
              type="button"
              className={button}
              disabled={locked || i === order.length - 1}
              aria-label={`Move down: ${question.items[item]}`}
              onClick={() => move(i, i + 1)}
            >
              ↓
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
