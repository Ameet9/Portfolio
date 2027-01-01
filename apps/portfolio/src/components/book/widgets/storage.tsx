import { useState } from 'react';
import { button, input, muted, primaryButton } from '../ui';
import { Choice, Slider, Stat } from './controls';

type Row = [key: string, value: string | null];
const MEMTABLE_LIMIT = 3;

const byKey = (rows: Row[]) => [...rows].sort(([a], [b]) => (a < b ? -1 : 1));

export function LsmWidget() {
  const [memtable, setMemtable] = useState<Row[]>([['mew', '1078']]);
  /** Newest segment first. */
  const [segments, setSegments] = useState<Row[][]>([
    [
      ['mew', '1060'],
      ['purr', '2103'],
      ['yawn', '511'],
    ],
  ]);
  const [key, setKey] = useState('purr');
  const [value, setValue] = useState('2104');
  const [message, setMessage] = useState('Write some keys, then read one.');

  const write = (v: string | null) => {
    if (!key.trim()) return;
    const next = byKey([...memtable.filter(([k]) => k !== key), [key, v]]);
    if (next.length > MEMTABLE_LIMIT) {
      setSegments([next, ...segments]);
      setMemtable([]);
      setMessage(`The memtable was full, so it was written to disk as a new sorted segment.`);
    } else {
      setMemtable(next);
      setMessage(
        v === null ? `Wrote a tombstone for ${key}.` : `Stored ${key} in the memtable.`,
      );
    }
  };

  const read = () => {
    const places: [string, Row[]][] = [
      ['the memtable', memtable],
      ...segments.map((s, i): [string, Row[]] => [`segment ${segments.length - i}`, s]),
    ];
    for (const [i, [name, rows]] of places.entries()) {
      const row = rows.find(([k]) => k === key);
      if (!row) continue;
      const checked = `after checking ${i + 1} ${i ? 'places' : 'place'}`;
      setMessage(
        row[1] === null
          ? `${key} is deleted: tombstone in ${name}, ${checked}.`
          : `${key} = ${row[1]}, found in ${name}, ${checked}.`,
      );
      return;
    }
    setMessage(`${key} does not exist. All ${places.length} places were checked.`);
  };

  const compact = () => {
    const merged = new Map<string, string | null>();
    for (const segment of [...segments].reverse()) for (const [k, v] of segment) merged.set(k, v);
    const rows = byKey([...merged].filter(([, v]) => v !== null));
    setMessage(
      `Merged ${segments.length} segments. Kept the newest value of each key and dropped tombstones.`,
    );
    setSegments(rows.length ? [rows] : []);
  };

  const Table = ({ title, rows }: { title: string; rows: Row[] }) => (
    <div className="rounded-lg border border-gray-300 dark:border-gray-700 p-3 text-sm min-w-36">
      <p className="font-semibold mb-1">{title}</p>
      {rows.length ? (
        <ul>
          {rows.map(([k, v]) => (
            <li key={k}>
              {k}: {v ?? <em>deleted</em>}
            </li>
          ))}
        </ul>
      ) : (
        <p className={muted}>empty</p>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-sm">
          <span className="block mb-1">Key</span>
          <input
            className={`${input} w-28`}
            value={key}
            maxLength={12}
            onChange={(e) => setKey(e.target.value)}
          />
        </label>
        <label className="text-sm">
          <span className="block mb-1">Value</span>
          <input
            className={`${input} w-28`}
            value={value}
            maxLength={12}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        <button type="button" className={primaryButton} onClick={() => write(value)}>
          Write
        </button>
        <button type="button" className={button} onClick={read}>
          Read
        </button>
        <button type="button" className={button} onClick={() => write(null)}>
          Delete
        </button>
        <button
          type="button"
          className={button}
          disabled={segments.length < 2}
          onClick={compact}
        >
          Compact
        </button>
      </div>
      <p className="text-sm font-medium" aria-live="polite">
        {message}
      </p>
      <div className="flex flex-wrap gap-3">
        <Table title="Memtable (memory)" rows={memtable} />
        {segments.map((rows, i) => (
          <Table key={segments.length - i} title={`Segment ${segments.length - i}`} rows={rows} />
        ))}
      </div>
      <p className={`text-sm ${muted}`}>
        The memtable holds {MEMTABLE_LIMIT} keys here. The newest segment comes first.
      </p>
    </div>
  );
}

export function RebalanceWidget() {
  const [before, setBefore] = useState(10);
  const keys = Array.from({ length: 10000 }, (_, i) => Math.imul(i + 1, 2654435761) >>> 0);
  const after = before + 1;
  const moved = keys.filter((h) => h % before !== h % after).length / keys.length;
  return (
    <div className="space-y-4">
      <Slider label="Nodes before adding one" value={before} min={2} max={30} onChange={setBefore} />
      <div className="grid gap-3 sm:grid-cols-2" aria-live="polite">
        <Stat label={`hash mod N: keys that move from ${before} to ${after} nodes`}>
          {(moved * 100).toFixed(0)}%
        </Stat>
        <Stat label="Fixed number of partitions: keys that move">
          {(100 / after).toFixed(0)}%
        </Stat>
      </div>
      <p className={`text-sm ${muted}`}>
        Counted for 10,000 keys. With fixed partitions, the new node takes an equal share from the
        others and nothing else moves.
      </p>
    </div>
  );
}

const events = [1, 2, 4, 6, 7, 13, 14, 16, 23, 24];
const windowKinds = [
  ['tumbling', 'Tumbling'],
  ['hopping', 'Hopping'],
  ['sliding', 'Sliding'],
  ['session', 'Session'],
] as const;
type WindowKind = (typeof windowKinds)[number][0];

const windowInfo: Record<WindowKind, string> = {
  tumbling: 'Fixed length of 5 minutes. Every event is in exactly one window.',
  hopping: 'Length 10 minutes, a new one every 5. Windows overlap, which smooths the result.',
  sliding: 'All events within 5 minutes of each other. No fixed borders. One window per event here.',
  session: 'No fixed length. A window ends after 5 minutes without events.',
};

function makeWindows(kind: WindowKind): [label: string, events: number[]][] {
  const between = (from: number, to: number) => events.filter((e) => e >= from && e < to);
  const fixed = (length: number) =>
    [0, 5, 10, 15, 20].map((from): [string, number[]] => [
      `${from} to ${from + length}`,
      between(from, from + length),
    ]);
  if (kind === 'tumbling') return fixed(5);
  if (kind === 'hopping') return fixed(10);
  if (kind === 'sliding')
    return events.map((e) => [`5 min up to ${e}`, events.filter((x) => x > e - 5 && x <= e)]);
  const sessions: number[][] = [];
  for (const e of events) {
    const last = sessions[sessions.length - 1];
    if (last && e - last[last.length - 1] < 5) last.push(e);
    else sessions.push([e]);
  }
  return sessions.map((s, i) => [`Session ${i + 1}`, s]);
}

export function WindowsWidget() {
  const [kind, setKind] = useState<WindowKind>('tumbling');
  return (
    <div className="space-y-4">
      <Choice label="Type of window" options={windowKinds} value={kind} onChange={setKind} />
      <p className="text-sm">
        Events at minutes {events.join(', ')}. {windowInfo[kind]}
      </p>
      <ul className="space-y-1.5 text-sm" aria-live="polite">
        {makeWindows(kind).map(([label, inside]) => (
          <li key={label} className="flex flex-wrap items-center gap-1.5">
            <span className={`w-28 ${muted}`}>{label}</span>
            {inside.map((e) => (
              <span key={e} className="px-2 py-0.5 rounded bg-blue-600 text-white tabular-nums">
                {e}
              </span>
            ))}
            <span className={muted}>count {inside.length}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
