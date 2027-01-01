import type { RingDiagram } from '../../data/book/types';

const R = 118;
const CX = 210;
const CY = 172;

const at = (deg: number, r: number) => {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: CX + r * Math.cos(rad), y: CY + r * Math.sin(rad) };
};

function arc(from: number, to: number, r: number) {
  const span = (to - from + 360) % 360;
  const a = at(from, r);
  const b = at(to, r);
  return `M${a.x} ${a.y} A${r} ${r} 0 ${span > 180 ? 1 : 0} 1 ${b.x} ${b.y}`;
}

const dot: Record<string, string> = {
  server: 'fill-blue-600 dark:fill-blue-400',
  key: 'fill-amber-500',
  new: 'fill-emerald-600 dark:fill-emerald-400',
  gone: 'fill-white dark:fill-gray-900 stroke-red-500 stroke-2',
  alt: 'fill-purple-600 dark:fill-purple-400',
};

const names: Record<string, string> = {
  server: 'Server',
  key: 'Key',
  new: 'New or highlighted server',
  gone: 'Removed server',
  alt: 'Second server',
};

export default function RingView({ diagram }: { diagram: RingDiagram }) {
  const points = diagram.points.map((text) => {
    const [label, deg, type] = text.split('|');
    return { label, deg: Number(deg), type };
  });
  const find = (label: string) => points.find((p) => p.label === label)!;
  const types = [...new Set(points.map((p) => p.type))];

  return (
    <div>
      <svg
        viewBox="0 0 420 344"
        className="block mx-auto w-full max-w-[420px] h-auto"
        role="img"
        aria-label={`Hash ring: ${diagram.title}`}
      >
        <circle
          cx={CX}
          cy={CY}
          r={R}
          fill="none"
          strokeWidth={3}
          className="stroke-gray-300 dark:stroke-gray-600"
        />
        {diagram.arcs?.map((text) => {
          const [range, label] = text.split('|');
          const [from, to] = range.split(',').map(Number);
          return (
            <g key={text}>
              <path
                d={arc(from, to, R)}
                fill="none"
                strokeWidth={9}
                className="stroke-emerald-500/50"
              />
              <text
                x={CX}
                y={CY + 4}
                textAnchor="middle"
                className="fill-emerald-700 dark:fill-emerald-300 text-[11px] font-medium"
              >
                {label}
              </text>
            </g>
          );
        })}
        {diagram.moves?.map((text) => {
          const [, key, , server] = /^(.+?)([>~])(.+)$/.exec(text)!;
          const from = find(key).deg;
          const to = find(server).deg;
          const end = at(to - 5, R - 16);
          const angle = to + 5;
          return (
            <g key={text}>
              <path
                d={arc(from, to - 6, R - 16)}
                fill="none"
                strokeWidth={2}
                strokeDasharray={text.includes('~') ? '4 3' : undefined}
                className="stroke-amber-500"
              />
              <path
                d="M-5 -4.5 L4 0 L-5 4.5 z"
                transform={`translate(${end.x} ${end.y}) rotate(${angle})`}
                className="fill-amber-500"
              />
            </g>
          );
        })}
        {points.map((p, i) => {
          const position = at(p.deg, R);
          const text = at(p.deg, R + 20);
          const side = Math.sin((p.deg * Math.PI) / 180);
          return (
            <g key={`${p.label}-${i}`}>
              <circle
                cx={position.x}
                cy={position.y}
                r={p.type === 'key' ? 6 : 9}
                className={dot[p.type]}
              />
              <text
                x={text.x}
                y={text.y + 4}
                textAnchor={Math.abs(side) < 0.3 ? 'middle' : side > 0 ? 'start' : 'end'}
                className={`text-[12px] font-medium ${p.type === 'gone' ? 'fill-red-600 dark:fill-red-400 line-through' : 'fill-gray-900 dark:fill-gray-100'}`}
              >
                {p.label}
              </text>
            </g>
          );
        })}
      </svg>
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 mt-1 text-xs text-gray-600 dark:text-gray-400">
        {types.map((type) => (
          <li key={type} className="flex items-center gap-1.5">
            <svg width="12" height="12" aria-hidden="true">
              <circle cx="6" cy="6" r="5" className={dot[type]} />
            </svg>
            {names[type]}
          </li>
        ))}
      </ul>
    </div>
  );
}
