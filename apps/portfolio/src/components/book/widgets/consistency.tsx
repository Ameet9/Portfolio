import { useState } from 'react';
import { Choice, Slider } from './controls';

const caps = {
  CP: {
    keeps: 'Consistency and partition tolerance',
    drops: 'Availability',
    text: 'When the network splits, it refuses or blocks requests that could make replicas disagree. Users may see an error, but never old data.',
    fits: 'Bank balances, seat bookings, configuration and leader election.',
    systems: 'ZooKeeper, etcd, HBase.',
  },
  AP: {
    keeps: 'Availability and partition tolerance',
    drops: 'Consistency',
    text: 'When the network splits, every reachable node keeps answering. Some answers may be old, and the replicas sync after the split.',
    fits: 'Likes, feeds, shopping carts and presence.',
    systems: 'Cassandra, Dynamo-style stores, CouchDB.',
  },
  CA: {
    keeps: 'Consistency and availability',
    drops: 'Partition tolerance',
    text: 'It works only if the network never fails. Real networks do fail, so no distributed system can be CA.',
    fits: 'Only a system on a single machine, where there is no network to split.',
    systems: 'None that are distributed.',
  },
};

type Cap = keyof typeof caps;

export function CapWidget() {
  const [pick, setPick] = useState<Cap>('CP');
  const info = caps[pick];
  const circles = [
    { id: 'C', name: 'Consistency', cx: 110, cy: 88 },
    { id: 'A', name: 'Availability', cx: 200, cy: 88 },
    { id: 'P', name: 'Partition tolerance', cx: 155, cy: 162 },
  ];
  return (
    <div className="grid gap-5 md:grid-cols-2 items-center">
      <div>
        <svg
          viewBox="0 0 310 252"
          className="w-full max-w-xs mx-auto"
          role="img"
          aria-label="Three overlapping circles for consistency, availability and partition tolerance"
        >
          {circles.map((c) => (
            <g key={c.id}>
              <circle
                cx={c.cx}
                cy={c.cy}
                r={70}
                className={
                  pick.includes(c.id)
                    ? 'fill-blue-500/30 stroke-blue-600 dark:stroke-blue-400 stroke-2'
                    : 'fill-transparent stroke-gray-400 stroke-1'
                }
              />
            </g>
          ))}
          <g className="fill-gray-900 dark:fill-gray-100 text-[12px] font-medium">
            <text x={92} y={72} textAnchor="middle">
              Consistency
            </text>
            <text x={218} y={72} textAnchor="middle">
              Availability
            </text>
            <text x={155} y={196} textAnchor="middle">
              Partition
            </text>
            <text x={155} y={210} textAnchor="middle">
              tolerance
            </text>
          </g>
        </svg>
        <div className="flex justify-center">
          <Choice
            label="Combination"
            value={pick}
            onChange={setPick}
            options={[
              ['CP', 'CP'],
              ['AP', 'AP'],
              ['CA', 'CA'],
            ]}
          />
        </div>
      </div>
      <dl className="text-sm space-y-2" aria-live="polite">
        <div>
          <dt className="font-semibold">Keeps</dt>
          <dd>{info.keeps}</dd>
        </div>
        <div>
          <dt className="font-semibold">Gives up</dt>
          <dd>{info.drops}</dd>
        </div>
        <div>
          <dt className="font-semibold">What happens</dt>
          <dd>{info.text}</dd>
        </div>
        <div>
          <dt className="font-semibold">Good for</dt>
          <dd>{info.fits}</dd>
        </div>
        <div>
          <dt className="font-semibold">Examples</dt>
          <dd>{info.systems}</dd>
        </div>
      </dl>
    </div>
  );
}

export function QuorumWidget() {
  const [n, setN] = useState(3);
  const [w, setW] = useState(2);
  const [r, setR] = useState(2);
  const strong = w + r > n;
  const changeN = (value: number) => {
    setN(value);
    setW(Math.min(w, value));
    setR(Math.min(r, value));
  };
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="space-y-4">
        <Slider label="N: replicas" value={n} min={1} max={7} onChange={changeN} />
        <Slider label="W: acknowledgements for a write" value={w} min={1} max={n} onChange={setW} />
        <Slider label="R: answers for a read" value={r} min={1} max={n} onChange={setR} />
      </div>
      <div className="space-y-3">
        <p className="text-sm">The worst case: writes use the first nodes, reads use the last.</p>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: n }, (_, i) => {
            const written = i < w;
            const read = i >= n - r;
            return (
              <div
                key={i}
                className={`w-16 rounded-lg border-2 p-1.5 text-center text-xs ${
                  written && read
                    ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950'
                    : 'border-gray-300 dark:border-gray-700'
                }`}
              >
                <strong className="block text-sm">s{i}</strong>
                {written ? 'write ' : ''}
                {written && read ? '+ ' : ''}
                {read ? 'read' : ''}
                {!written && !read ? 'not used' : ''}
              </div>
            );
          })}
        </div>
        <div
          aria-live="polite"
          className={`rounded-lg border-l-4 p-3 text-sm ${
            strong
              ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50'
              : 'border-amber-500 bg-amber-50 dark:bg-amber-950/50'
          }`}
        >
          <p className="font-semibold">
            W + R = {w + r} {strong ? '>' : '≤'} N = {n}
          </p>
          <p>
            {strong
              ? 'Strong consistency: every read reaches at least one node with the latest write.'
              : 'Not guaranteed: a read can miss the latest write.'}
          </p>
          <p className="mt-1">
            Writes survive {n - w} failed {n - w === 1 ? 'node' : 'nodes'}, reads survive {n - r}.
          </p>
        </div>
      </div>
    </div>
  );
}
