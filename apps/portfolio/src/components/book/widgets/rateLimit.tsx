import { useEffect, useRef, useState } from 'react';
import { button, muted } from '../ui';
import { Choice, Slider } from './controls';

export function TokenBucketWidget() {
  const [size, setSize] = useState(4);
  const [seconds, setSeconds] = useState(3);
  const [tokens, setTokens] = useState(4);
  const [log, setLog] = useState<{ id: number; ok: boolean }[]>([]);
  const next = useRef(1);

  useEffect(() => {
    const timer = setInterval(() => setTokens((t) => Math.min(size, t + 1)), seconds * 1000);
    return () => clearInterval(timer);
  }, [size, seconds]);

  const send = () => {
    const ok = tokens > 0;
    if (ok) setTokens(tokens - 1);
    setLog((l) => [{ id: next.current++, ok }, ...l].slice(0, 10));
  };

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="space-y-4">
        <Slider
          label="Bucket size"
          value={size}
          min={1}
          max={8}
          onChange={(v) => {
            setSize(v);
            setTokens((t) => Math.min(t, v));
          }}
        />
        <Slider
          label="Seconds until one token is added"
          value={seconds}
          min={1}
          max={6}
          onChange={setSeconds}
        />
        <button type="button" className={button} onClick={send}>
          Send a request
        </button>
      </div>
      <div>
        <p className="text-sm mb-2" aria-live="polite">
          Tokens: <strong>{tokens}</strong> of {size}
        </p>
        <div className="flex flex-wrap gap-2 border-2 border-t-0 rounded-b-xl border-gray-400 p-3 min-h-16 max-w-56">
          {Array.from({ length: tokens }, (_, i) => (
            <span key={i} className="block size-6 rounded-full bg-amber-500" aria-hidden="true" />
          ))}
        </div>
        <ul className="mt-3 text-sm space-y-0.5">
          {log.map((entry) => (
            <li
              key={entry.id}
              className={
                entry.ok
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }
            >
              Request {entry.id}: {entry.ok ? 'accepted' : 'rejected with 429'}
            </li>
          ))}
          {!log.length && <li className={muted}>No requests yet.</li>}
        </ul>
      </div>
    </div>
  );
}

const LIMIT = 5;

/** Request times in seconds. The limit is five per 60 seconds. */
const patterns = {
  edge: {
    name: 'Burst at the edge',
    times: [50, 52, 54, 56, 58, 62, 64, 66, 68, 70],
    text: 'Ten requests in 20 seconds, on both sides of the minute.',
  },
  steady: {
    name: 'Steady',
    times: [5, 17, 29, 41, 53, 65, 77, 89, 101, 113],
    text: 'One request every 12 seconds, which is exactly the limit.',
  },
  early: {
    name: 'Early burst',
    times: [2, 4, 6, 8, 10, 12, 14, 80, 90, 100],
    text: 'Seven requests at the start, then a pause.',
  },
};

type Pattern = keyof typeof patterns;

export function runWindows(times: number[]) {
  const fixedCount: Record<number, number> = {};
  const fixed = times.map((t) => {
    const window = Math.floor(t / 60);
    if ((fixedCount[window] ?? 0) >= LIMIT) return false;
    fixedCount[window] = (fixedCount[window] ?? 0) + 1;
    return true;
  });

  // The log keeps rejected requests as well, as described in the book.
  let entries: number[] = [];
  const log = times.map((t) => {
    entries = entries.filter((e) => e > t - 60);
    entries.push(t);
    return entries.length <= LIMIT;
  });

  const slidingCount: Record<number, number> = {};
  const counter = times.map((t) => {
    const window = Math.floor(t / 60);
    const overlap = 1 - (t % 60) / 60;
    const estimate = (slidingCount[window] ?? 0) + (slidingCount[window - 1] ?? 0) * overlap;
    if (Math.floor(estimate) >= LIMIT) return false;
    slidingCount[window] = (slidingCount[window] ?? 0) + 1;
    return true;
  });
  return { fixed, log, counter };
}

export function WindowCompareWidget() {
  const [pattern, setPattern] = useState<Pattern>('edge');
  const { times, text } = patterns[pattern];
  const result = runWindows(times);
  const rows = [
    ['Fixed window counter', result.fixed],
    ['Sliding window log', result.log],
    ['Sliding window counter', result.counter],
  ] as const;
  return (
    <div className="space-y-4">
      <Choice
        label="Traffic pattern"
        value={pattern}
        onChange={setPattern}
        options={(Object.keys(patterns) as Pattern[]).map((id) => [id, patterns[id].name] as const)}
      />
      <p className="text-sm">{text} Limit: 5 requests per minute.</p>
      <div className="space-y-4" aria-live="polite">
        {rows.map(([name, accepted]) => (
          <div key={name}>
            <p className="text-sm flex justify-between">
              <span className="font-medium">{name}</span>
              <span>{accepted.filter(Boolean).length} of 10 accepted</span>
            </p>
            <div className="relative h-9 mt-1 rounded bg-gray-100 dark:bg-gray-800">
              <span className="absolute inset-y-0 left-1/2 border-l-2 border-dashed border-gray-500" />
              {accepted.map((ok, i) => (
                <span
                  key={times[i]}
                  title={`${times[i]} s: ${ok ? 'accepted' : 'rejected'}`}
                  className={`absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${ok ? 'bg-emerald-600' : 'border-2 border-red-500 bg-white dark:bg-gray-900'}`}
                  style={{ left: `${(times[i] / 120) * 100}%` }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className={`text-xs ${muted}`}>
        Two minutes from left to right. The dashed line is the start of the second minute. Filled =
        accepted, outlined = rejected.
      </p>
    </div>
  );
}
