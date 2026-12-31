import { useMemo, useState } from 'react';
import { button, input, muted } from '../ui';

const start: Record<string, number> = {
  tree: 10,
  try: 29,
  true: 35,
  toy: 14,
  wish: 25,
  win: 50,
  best: 35,
  bet: 29,
  bee: 20,
  be: 15,
  beer: 10,
  buy: 14,
};

interface TrieNode {
  children: Map<string, TrieNode>;
  top: [string, number][];
}

/** Every node stores its five best queries, as in the optimised design. */
export function buildTrie(words: Record<string, number>): TrieNode {
  const root: TrieNode = { children: new Map(), top: [] };
  for (const [word, count] of Object.entries(words)) {
    let node = root;
    for (const letter of word) {
      let child = node.children.get(letter);
      if (!child) {
        child = { children: new Map(), top: [] };
        node.children.set(letter, child);
      }
      node = child;
      node.top = [...node.top, [word, count] as [string, number]]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);
    }
  }
  return root;
}

export default function TrieWidget() {
  const [words, setWords] = useState(start);
  const [prefix, setPrefix] = useState('be');
  const [word, setWord] = useState('');
  const [frequency, setFrequency] = useState(40);
  const trie = useMemo(() => buildTrie(words), [words]);

  let node: TrieNode | undefined = trie;
  const path: { text: string; found: boolean }[] = [];
  for (const letter of prefix) {
    node = node?.children.get(letter);
    path.push({ text: (path[path.length - 1]?.text ?? '') + letter, found: !!node });
  }
  const clean = (text: string) =>
    text
      .toLowerCase()
      .replace(/[^a-z]/g, '')
      .slice(0, 14);

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="space-y-3">
        <label className="text-sm block">
          <span className="block mb-1">Type a prefix</span>
          <input
            value={prefix}
            onChange={(e) => setPrefix(clean(e.target.value))}
            className={`${input} w-full`}
          />
        </label>
        <div className="flex flex-wrap items-center gap-1 text-sm">
          <span className="px-2 py-1 rounded border border-gray-400">root</span>
          {path.map((p) => (
            <span key={p.text} className="flex items-center gap-1">
              <span aria-hidden="true">→</span>
              <span
                className={`px-2 py-1 rounded border ${p.found ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950' : 'border-red-500 border-dashed'}`}
              >
                {p.text}
              </span>
            </span>
          ))}
        </div>
        <div aria-live="polite">
          {!prefix ? (
            <p className={`text-sm ${muted}`}>Type a letter to begin.</p>
          ) : node ? (
            <ol className="text-sm divide-y divide-gray-200 dark:divide-gray-800 border border-gray-200 dark:border-gray-800 rounded-lg">
              {node.top.map(([text, count]) => (
                <li key={text} className="flex justify-between px-3 py-1.5">
                  <span>
                    <strong>{prefix}</strong>
                    {text.slice(prefix.length)}
                  </span>
                  <span className={muted}>{count}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm">No node for “{prefix}”, so there are no suggestions.</p>
          )}
        </div>
      </div>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!word) return;
          setWords({ ...words, [word]: frequency });
          setWord('');
        }}
      >
        <p className="text-sm font-medium">Add or change a word</p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm">
            <span className="block mb-1">Word</span>
            <input
              value={word}
              onChange={(e) => setWord(clean(e.target.value))}
              className={`${input} w-32`}
            />
          </label>
          <label className="text-sm">
            <span className="block mb-1">Frequency</span>
            <input
              type="number"
              min={1}
              value={frequency}
              onChange={(e) => setFrequency(Math.max(1, Number(e.target.value) || 1))}
              className={`${input} w-24`}
            />
          </label>
          <button type="submit" className={button} disabled={!word}>
            Add
          </button>
        </div>
        <p className={`text-xs ${muted}`}>
          Known words:{' '}
          {Object.entries(words)
            .map(([w, f]) => `${w} ${f}`)
            .join(', ')}
        </p>
      </form>
    </div>
  );
}
