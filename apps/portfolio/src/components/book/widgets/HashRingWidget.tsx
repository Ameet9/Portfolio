import { useMemo, useState } from 'react';
import { button, muted } from '../ui';
import { Slider, Stat } from './controls';

const KEYS = Array.from({ length: 200 }, (_, i) => `key${i}`);
const colors = [
  '#2563eb',
  '#059669',
  '#9333ea',
  '#d97706',
  '#e11d48',
  '#0891b2',
  '#65a30d',
  '#c026d3',
];

/** FNV-1a with a final mix, mapped to a position between 0 and 1. */
export function ringPosition(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 2 ** 32;
}

function assign(servers: number[], virtual: number) {
  const points = servers
    .flatMap((s) =>
      Array.from({ length: virtual }, (_, v) => ({ s, at: ringPosition(`s${s}#${v}`) })),
    )
    .sort((a, b) => a.at - b.at);
  const owner = KEYS.map((key) => {
    const at = ringPosition(key);
    return (points.find((p) => p.at >= at) ?? points[0]).s;
  });
  return { points, owner };
}

export default function HashRingWidget() {
  const [servers, setServers] = useState([0, 1, 2, 3]);
  const [virtual, setVirtual] = useState(1);
  const [before, setBefore] = useState<number[] | null>(null);

  const { points, owner } = useMemo(() => assign(servers, virtual), [servers, virtual]);
  const counts = servers.map((s) => owner.filter((o) => o === s).length);
  const moved = before ? owner.filter((o, i) => o !== before[i]).length : null;
  const modulo = before
    ? KEYS.filter((k) => {
        const h = Math.floor(ringPosition(k) * 1e9);
        const previous = new Set(before).size;
        return h % previous !== h % servers.length;
      }).length
    : null;

  const change = (next: number[]) => {
    setBefore(owner);
    setServers(next);
  };
  const free = colors.findIndex((_, i) => !servers.includes(i));

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div>
        <svg
          viewBox="0 0 260 260"
          className="w-full max-w-72 mx-auto"
          role="img"
          aria-label={`Ring with ${servers.length} servers and ${KEYS.length} keys`}
        >
          <circle
            cx={130}
            cy={130}
            r={100}
            fill="none"
            strokeWidth={2}
            className="stroke-gray-400"
          />
          {KEYS.map((key, i) => {
            const a = ringPosition(key) * 2 * Math.PI - Math.PI / 2;
            const isMoved = before && before[i] !== owner[i];
            return (
              <circle
                key={key}
                cx={130 + 84 * Math.cos(a)}
                cy={130 + 84 * Math.sin(a)}
                r={isMoved ? 4.5 : 2.5}
                fill={colors[owner[i]]}
              />
            );
          })}
          {points.map((p, i) => {
            const a = p.at * 2 * Math.PI - Math.PI / 2;
            return (
              <circle
                key={i}
                cx={130 + 100 * Math.cos(a)}
                cy={130 + 100 * Math.sin(a)}
                r={virtual > 5 ? 4 : 8}
                fill={colors[p.s]}
                strokeWidth={1.5}
                className="stroke-white dark:stroke-gray-900"
              />
            );
          })}
        </svg>
        <p className={`text-xs text-center ${muted}`}>
          Outer dots are servers. Inner dots are 200 keys, coloured by owner. Larger ones just
          moved.
        </p>
      </div>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={button}
            disabled={free < 0}
            onClick={() => change([...servers, free])}
          >
            Add a server
          </button>
        </div>
        <Slider
          label="Virtual nodes per server"
          value={virtual}
          min={1}
          max={60}
          onChange={(v) => {
            setVirtual(v);
            setBefore(null);
          }}
        />
        <ul className="space-y-1.5">
          {servers.map((s, i) => (
            <li key={s} className="flex items-center gap-2 text-sm">
              <span className="w-6">s{s}</span>
              <span className="flex-1 h-4 rounded bg-gray-100 dark:bg-gray-800">
                <span
                  className="block h-full rounded"
                  style={{ width: `${(counts[i] / KEYS.length) * 100}%`, background: colors[s] }}
                />
              </span>
              <span className="w-16 tabular-nums">{counts[i]} keys</span>
              <button
                type="button"
                className={button}
                aria-label={`Remove server ${s}`}
                disabled={servers.length === 1}
                onClick={() => change(servers.filter((x) => x !== s))}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-2 gap-3" aria-live="polite">
          <Stat label="Keys moved on the ring">{moved === null ? '–' : `${moved} of 200`}</Stat>
          <Stat label="With hash % N instead">{modulo === null ? '–' : `${modulo} of 200`}</Stat>
        </div>
      </div>
    </div>
  );
}
