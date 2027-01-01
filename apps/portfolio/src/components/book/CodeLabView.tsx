import { useEffect, useRef, useState } from 'react';
import type { CodeLab } from '../../data/book/types';
import { button, card, muted, primaryButton } from './ui';

const TIME_LIMIT = 3000;

/** Runs before the reader's code and sends console output back to the page. */
const setup = `
const show = (v) => {
  if (typeof v === 'string') return v;
  if (typeof v === 'bigint') return v + 'n';
  try { return JSON.stringify(v, (k, x) => typeof x === 'bigint' ? x + 'n' : x) ?? String(v); }
  catch { return String(v); }
};
let lines = 0;
console.log = (...args) => {
  if (lines++ < 200) postMessage({ line: args.map(show).join(' ') });
};
`;

/** The code runs in a worker, so an endless loop cannot freeze the page. */
export default function CodeLabView({ lab }: { lab: CodeLab }) {
  const [code, setCode] = useState(lab.code);
  const [output, setOutput] = useState<string[] | null>(null);
  const [running, setRunning] = useState(false);
  const stop = useRef<() => void>();

  useEffect(() => () => stop.current?.(), []);

  const run = () => {
    stop.current?.();
    setOutput([]);
    setRunning(true);
    const url = URL.createObjectURL(
      new Blob([`${setup}\n(() => {\n${code}\n})();\npostMessage({ done: true });`], {
        type: 'text/javascript',
      }),
    );
    const worker = new Worker(url);
    const add = (line: string) => setOutput((lines) => [...(lines ?? []), line]);
    const finish = () => {
      clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      setRunning(false);
    };
    const timer = setTimeout(() => {
      add('Stopped after 3 seconds. Is there an endless loop?');
      finish();
    }, TIME_LIMIT);
    worker.onmessage = ({ data }) => (data.done ? finish() : add(data.line));
    worker.onerror = (event) => {
      event.preventDefault();
      add(event.message);
      finish();
    };
    stop.current = finish;
  };

  return (
    <div className={`${card} overflow-hidden`}>
      <div className="px-4 py-3 bg-gray-50 dark:bg-gray-800/50">
        <p className="font-semibold">{lab.title}</p>
        <p className={`text-sm ${muted}`}>{lab.task}</p>
      </div>
      <textarea
        aria-label={`Code: ${lab.title}`}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        spellCheck={false}
        autoCapitalize="off"
        rows={Math.min(24, lab.code.split('\n').length + 1)}
        className="block w-full p-4 font-mono text-sm leading-relaxed bg-gray-900 text-gray-100 whitespace-pre overflow-x-auto resize-y focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-500"
      />
      <div className="p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          <button type="button" className={primaryButton} onClick={run} disabled={running}>
            {running ? 'Running…' : 'Run'}
          </button>
          <button
            type="button"
            className={button}
            onClick={() => {
              setCode(lab.code);
              setOutput(null);
            }}
          >
            Reset
          </button>
        </div>
        {output && (
          <pre
            aria-live="polite"
            className="text-sm p-3 rounded-lg bg-gray-100 dark:bg-gray-800 overflow-x-auto"
          >
            {output.join('\n') || (running ? '' : 'No output. Use console.log to print something.')}
          </pre>
        )}
      </div>
    </div>
  );
}
