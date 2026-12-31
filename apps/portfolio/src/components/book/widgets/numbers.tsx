import { useState } from 'react';
import { muted } from '../ui';
import { Choice, NumberField, Stat } from './controls';

/** [operation, 2010 ns, 2020 ns]. Missing values are not in that source. */
const latencies: [string, number | null, number | null][] = [
  ['L1 cache reference', 0.5, 1],
  ['Branch mispredict', 5, 3],
  ['L2 cache reference', 7, 4],
  ['Mutex lock or unlock', 100, 17],
  ['Main memory reference', 100, 100],
  ['Send 2 KB over the network', 20_000, 44],
  ['Compress 1 KB', 10_000, 2_000],
  ['Read 1 MB from memory', 250_000, 3_000],
  ['SSD random read', null, 16_000],
  ['Read 1 MB from SSD', null, 49_000],
  ['Round trip in one data center', 500_000, 500_000],
  ['Read 1 MB from disk', 30_000_000, 825_000],
  ['Disk seek', 10_000_000, 2_000_000],
  ['Read 1 MB from network', 10_000_000, null],
  ['California to Netherlands round trip', 150_000_000, 150_000_000],
];

export function formatNs(ns: number) {
  if (ns < 1000) return `${ns} ns`;
  if (ns < 1e6) return `${ns / 1000} µs`;
  return `${ns / 1e6} ms`;
}

/** The same duration if one nanosecond took one second. */
function humanScale(ns: number) {
  if (ns < 60) return ns === 1 ? '1 second' : `${ns} seconds`;
  if (ns < 3600) return `${Math.round(ns / 60)} minutes`;
  if (ns < 86_400) return `${Math.round(ns / 3600)} hours`;
  if (ns < 31_536_000) return `${Math.round(ns / 86_400)} days`;
  return `${(ns / 31_536_000).toFixed(1)} years`;
}

export function LatencyWidget() {
  const [year, setYear] = useState<2010 | 2020>(2020);
  const rows = latencies.flatMap(([name, old, recent]) => {
    const ns = year === 2010 ? old : recent;
    return ns === null ? [] : [{ name, ns }];
  });
  return (
    <div className="space-y-3">
      <Choice
        label="Year"
        value={year}
        onChange={setYear}
        options={[
          [2010, '2010 numbers'],
          [2020, '2020 numbers'],
        ]}
      />
      <ul className="space-y-2">
        {rows
          .sort((a, b) => a.ns - b.ns)
          .map(({ name, ns }) => (
            <li key={name} className="text-sm">
              <span className="flex flex-wrap justify-between gap-x-3">
                <span>{name}</span>
                <span>
                  <strong className="tabular-nums">{formatNs(ns)}</strong>
                  <span className={`${muted} text-xs`}> · feels like {humanScale(ns)}</span>
                </span>
              </span>
              <span className="block h-2.5 mt-0.5 rounded bg-gray-100 dark:bg-gray-800">
                <span
                  className="block h-full rounded bg-blue-600 transition-[width] duration-500"
                  style={{ width: `${((Math.log10(ns) + 0.6) / 8.8) * 100}%` }}
                />
              </span>
            </li>
          ))}
      </ul>
      <p className={`text-xs ${muted}`}>
        “Feels like” stretches one nanosecond to one second, so the gaps are easier to imagine.
      </p>
    </div>
  );
}

function formatBytes(bytes: number) {
  const units = ['bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB'];
  let i = 0;
  while (bytes >= 1000 && i < units.length - 1) {
    bytes /= 1000;
    i++;
  }
  return `${bytes.toFixed(bytes < 10 && i ? 1 : 0)} ${units[i]}`;
}

const count = (n: number) =>
  n >= 100
    ? Math.round(n).toLocaleString('en-US')
    : n.toLocaleString('en-US', { maximumFractionDigits: 2 });

export function EstimatorWidget() {
  const [users, setUsers] = useState(300);
  const [active, setActive] = useState(50);
  const [actions, setActions] = useState(2);
  const [media, setMedia] = useState(10);
  const [size, setSize] = useState(1);
  const [years, setYears] = useState(5);

  const daily = users * 1e6 * (active / 100);
  const qps = (daily * actions) / 86_400;
  const storage = daily * actions * (media / 100) * size * 1e6;

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="grid gap-3 sm:grid-cols-2">
        <NumberField label="Monthly users (million)" value={users} onChange={setUsers} />
        <NumberField label="Active each day (%)" value={active} onChange={setActive} />
        <NumberField label="Posts per active user a day" value={actions} onChange={setActions} />
        <NumberField label="Posts with media (%)" value={media} onChange={setMedia} />
        <NumberField label="Media size (MB)" value={size} onChange={setSize} />
        <NumberField label="Keep data for (years)" value={years} onChange={setYears} />
      </div>
      <div className="grid gap-3 grid-cols-2 content-start" aria-live="polite">
        <Stat label="Daily active users">{(daily / 1e6).toLocaleString('en-US')} million</Stat>
        <Stat label="Average QPS">{count(qps)}</Stat>
        <Stat label="Peak QPS (2 ×)">{count(qps * 2)}</Stat>
        <Stat label="Media per day">{formatBytes(storage)}</Stat>
        <Stat label={`Media in ${years} years`}>{formatBytes(storage * 365 * years)}</Stat>
      </div>
    </div>
  );
}
