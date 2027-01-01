import { useState } from 'react';
import { muted } from '../ui';
import { NumberField, Slider, Stat } from './controls';

const count = (n: number) => Math.round(n).toLocaleString('en-US');

export function FanOutWidget() {
  const [posts, setPosts] = useState(4600);
  const [reads, setReads] = useState(300000);
  const [followers, setFollowers] = useState(75);
  const atRead = posts + reads * followers;
  const atWrite = posts * followers + reads;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <NumberField label="Posts per second" value={posts} onChange={setPosts} />
        <NumberField label="Timeline reads per second" value={reads} onChange={setReads} />
        <NumberField
          label="Followers per user (average)"
          value={followers}
          onChange={setFollowers}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2" aria-live="polite">
        <Stat label="Work at read time, operations per second">{count(atRead)}</Stat>
        <Stat label="Work at write time, operations per second">{count(atWrite)}</Stat>
      </div>
      <p className="text-sm">
        {atRead === atWrite
          ? 'Both approaches need the same amount of work.'
          : atRead > atWrite
            ? 'Writing into each timeline is cheaper here.'
            : 'Building timelines when they are read is cheaper here.'}{' '}
        <span className={muted}>
          A simple model: each read or write of one follower’s data counts as one operation.
        </span>
      </p>
    </div>
  );
}

/** 100 made-up response times in ms: mostly fast, with a long tail. */
const times = Array.from({ length: 100 }, (_, i) => {
  const noise = ((i * 7919) % 97) / 97;
  if (i === 61) return 1900;
  if (i % 24 === 7) return Math.round(700 + noise * 400);
  return Math.round(120 + noise * 160);
});
const sorted = [...times].sort((a, b) => a - b);
const mean = times.reduce((a, b) => a + b, 0) / times.length;

export function PercentileWidget() {
  const [p, setP] = useState(95);
  const limit = sorted[p - 1];
  const highest = sorted[99];
  return (
    <div className="space-y-4">
      <div className="relative h-40" aria-hidden="true">
        <div className="absolute inset-0 flex items-end gap-px">
          {times.map((t, i) => (
            <div
              key={i}
              className={`flex-1 ${t > limit ? 'bg-red-500' : 'bg-blue-500'}`}
              style={{ height: `${(t / highest) * 100}%` }}
            />
          ))}
        </div>
        <div
          className="absolute inset-x-0 border-t-2 border-dashed border-gray-900 dark:border-gray-100"
          style={{ bottom: `${(limit / highest) * 100}%` }}
        />
      </div>
      <Slider label="Percentile" value={p} min={1} max={99} onChange={setP} />
      <div className="grid gap-3 grid-cols-3" aria-live="polite">
        <Stat label={`p${p}`}>{limit} ms</Stat>
        <Stat label="Median (p50)">{sorted[49]} ms</Stat>
        <Stat label="Mean">{Math.round(mean)} ms</Stat>
      </div>
      <p className="text-sm">
        {p} of 100 requests take {limit} ms or less. {100 - p} take as long or longer.
      </p>
    </div>
  );
}

export function TailWidget() {
  const [slow, setSlow] = useState(1);
  const [calls, setCalls] = useState(20);
  const share = (1 - (1 - slow / 100) ** calls) * 100;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Slider label="Slow calls, in percent" value={slow} min={1} max={20} onChange={setSlow} />
        <Slider
          label="Parallel calls per page"
          value={calls}
          min={1}
          max={100}
          onChange={setCalls}
        />
      </div>
      <div aria-live="polite">
        <Stat label="Pages with at least one slow call">{share.toFixed(1)}%</Stat>
      </div>
      <div className="h-3 rounded-full overflow-hidden bg-emerald-600" aria-hidden="true">
        <div className="h-full bg-red-500" style={{ width: `${share}%` }} />
      </div>
      <p className={`text-sm ${muted}`}>1 − (1 − p)^n, if calls are slow independently.</p>
    </div>
  );
}
