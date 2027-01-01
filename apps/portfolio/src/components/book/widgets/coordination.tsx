import { useState } from 'react';
import { button, muted } from '../ui';
import { Choice } from './controls';

const anomalies = [
  ['Dirty reads', 'Reading data that another transaction has not committed.'],
  ['Dirty writes', 'Overwriting data that another transaction has not committed.'],
  ['Read skew', 'Seeing different parts of the database at different points in time.'],
  ['Lost updates', 'Two read-modify-write cycles, and one overwrites the other.'],
  ['Write skew', 'Decisions based on data that is no longer true at commit.'],
  ['Phantom reads', 'Another write changes the result of your search.'],
] as const;

type Verdict = 'yes' | 'no' | 'some';
const isolation = {
  ru: { name: 'Read uncommitted', prevents: ['no', 'yes', 'no', 'no', 'no', 'no'] },
  rc: { name: 'Read committed', prevents: ['yes', 'yes', 'no', 'no', 'no', 'no'] },
  si: { name: 'Snapshot isolation', prevents: ['yes', 'yes', 'yes', 'some', 'no', 'some'] },
  s: { name: 'Serializable', prevents: ['yes', 'yes', 'yes', 'yes', 'yes', 'yes'] },
} satisfies Record<string, { name: string; prevents: Verdict[] }>;
type Level = keyof typeof isolation;

const verdicts: Record<Verdict, [string, string]> = {
  yes: ['Prevented', 'text-emerald-700 dark:text-emerald-400'],
  no: ['Possible', 'text-red-700 dark:text-red-400'],
  some: ['Depends', 'text-amber-800 dark:text-amber-300'],
};

export function IsolationWidget() {
  const [level, setLevel] = useState<Level>('rc');
  return (
    <div className="space-y-4">
      <Choice
        label="Isolation level"
        value={level}
        onChange={setLevel}
        options={(Object.keys(isolation) as Level[]).map((id) => [id, isolation[id].name] as const)}
      />
      <dl className="grid gap-3 sm:grid-cols-2 text-sm" aria-live="polite">
        {anomalies.map(([name, text], i) => {
          const [label, color] = verdicts[isolation[level].prevents[i]];
          return (
            <div key={name} className="rounded-lg border border-gray-200 dark:border-gray-800 p-3">
              <dt className="flex justify-between gap-2 font-semibold">
                {name} <span className={color}>{label}</span>
              </dt>
              <dd className={muted}>{text}</dd>
            </div>
          );
        })}
      </dl>
      <p className={`text-sm ${muted}`}>
        “Depends” under snapshot isolation: some databases detect lost updates automatically and
        others need explicit locks. It prevents simple phantom reads, but phantoms that cause write
        skew remain.
      </p>
    </div>
  );
}

const names = ['A', 'B', 'C'];

export function LamportWidget() {
  const [clock, setClock] = useState([0, 0, 0]);
  const [log, setLog] = useState<[time: number, node: number, text: string][]>([]);

  const event = (n: number) => {
    const next = clock.map((c, i) => (i === n ? c + 1 : c));
    setClock(next);
    setLog([...log, [next[n], n, 'local event']]);
  };
  const send = (from: number) => {
    const to = (from + 1) % names.length;
    const sent = clock[from] + 1;
    const received = Math.max(clock[to], sent) + 1;
    setClock(clock.map((c, i) => (i === from ? sent : i === to ? received : c)));
    setLog([
      ...log,
      [sent, from, `sends to ${names[to]}`],
      [received, to, `receives from ${names[from]}`],
    ]);
  };
  const ordered = [...log].sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {names.map((name, i) => (
          <div
            key={name}
            className="rounded-lg border border-gray-200 dark:border-gray-800 p-3 space-y-2"
          >
            <p className="font-semibold">
              Node {name}: counter {clock[i]}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button} onClick={() => event(i)}>
                Event on {name}
              </button>
              <button type="button" className={button} onClick={() => send(i)}>
                Send {name} → {names[(i + 1) % 3]}
              </button>
            </div>
          </div>
        ))}
      </div>
      {log.length > 0 ? (
        <>
          <p className="text-sm font-semibold">Total order by (counter, node)</p>
          <ol className="text-sm list-decimal pl-6 max-h-52 overflow-y-auto" aria-live="polite">
            {ordered.map(([time, n, text], i) => (
              <li key={i}>
                ({time}, {names[n]}) {text}
              </li>
            ))}
          </ol>
          <button
            type="button"
            className={button}
            onClick={() => {
              setClock([0, 0, 0]);
              setLog([]);
            }}
          >
            Reset
          </button>
        </>
      ) : (
        <p className={`text-sm ${muted}`}>
          Create events and send messages. A receiver jumps ahead of the counter it receives.
        </p>
      )}
    </div>
  );
}

const crashes = {
  before: [
    'A participant crashes before voting',
    'The coordinator gets no answer, so it times out and aborts the transaction everywhere. Nobody is stuck.',
  ],
  voted: [
    'A participant crashes after voting yes',
    'It has promised to commit. When it restarts, it must ask the coordinator what was decided and follow that.',
  ],
  undecided: [
    'The coordinator crashes after the yes votes, before deciding',
    'All participants are in doubt. They may neither commit nor abort, and keep their locks until the coordinator is back. It finds no commit record in its log, so it aborts.',
  ],
  decided: [
    'The coordinator crashes after writing its decision',
    'The decision is on disk, so it stands. Participants that have not heard it stay in doubt until the coordinator recovers and sends it again.',
  ],
} as const;
type Crash = keyof typeof crashes;

export function TwoPhaseWidget() {
  const [crash, setCrash] = useState<Crash>('undecided');
  return (
    <div className="space-y-4">
      <Choice
        label="Moment of the crash"
        value={crash}
        onChange={setCrash}
        options={(Object.keys(crashes) as Crash[]).map((id) => [id, crashes[id][0]] as const)}
      />
      <p className="text-sm rounded-lg border-l-4 border-blue-600 bg-blue-50 dark:bg-blue-950/50 p-3" aria-live="polite">
        {crashes[crash][1]}
      </p>
    </div>
  );
}
