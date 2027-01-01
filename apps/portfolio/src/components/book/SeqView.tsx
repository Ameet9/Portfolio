import { useId } from 'react';
import type { SequenceDiagram } from '../../data/book/types';
import { wrap } from './graphLayout';
import { parseMsg } from './seq';

const COL = 138;
const ROW = 38;
const TOP = 50;

export default function SeqView({ diagram, step }: { diagram: SequenceDiagram; step: number }) {
  const marker = useId();
  const { actors } = diagram;
  // Two actors look lost in a narrow drawing, so give them more room.
  const col = actors.length <= 3 ? 220 : COL;
  const x = (i: number) => 66 + i * col;
  const width = 132 + (actors.length - 1) * col;
  const height = TOP + diagram.msgs.length * ROW + 24;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      style={{ width, minWidth: width * 0.72 }}
      className="block mx-auto max-w-full h-auto"
      role="img"
      aria-label={`Sequence diagram: ${diagram.title}`}
    >
      <defs>
        <marker
          id={marker}
          viewBox="0 0 10 10"
          refX={9}
          refY={5}
          markerWidth={7}
          markerHeight={7}
          orient="auto"
        >
          <path d="M0 0 L10 5 L0 10 z" className="fill-gray-600 dark:fill-gray-300" />
        </marker>
      </defs>
      {actors.map((name, i) => {
        const lines = wrap(name, 16);
        return (
          <g key={name}>
            <line
              x1={x(i)}
              x2={x(i)}
              y1={38}
              y2={height - 6}
              strokeDasharray="4 4"
              className="stroke-gray-300 dark:stroke-gray-600"
            />
            <rect
              x={x(i) - 58}
              y={4}
              width={116}
              height={34}
              rx={8}
              className="fill-blue-50 stroke-blue-500 dark:fill-blue-950 dark:stroke-blue-400"
            />
            <text
              textAnchor="middle"
              className="fill-gray-900 dark:fill-gray-100 text-[12px] font-medium"
            >
              {lines.map((line, k) => (
                <tspan key={k} x={x(i)} y={25 + (k - (lines.length - 1) / 2) * 13}>
                  {line}
                </tspan>
              ))}
            </text>
          </g>
        );
      })}
      {diagram.msgs.map((text, i) => {
        const msg = parseMsg(text);
        const y = TOP + i * ROW + 24;
        const hidden = step > 0 && i + 1 > step;
        const current = step === i + 1;
        const group = `transition-opacity ${hidden ? 'opacity-10' : ''}`;
        if (msg.note !== undefined)
          return (
            <g key={i} className={group}>
              <text
                x={width / 2}
                y={y}
                textAnchor="middle"
                strokeWidth={5}
                paintOrder="stroke"
                className={`text-[11px] italic stroke-white dark:stroke-gray-900 ${current ? 'fill-blue-700 dark:fill-blue-300 font-semibold' : 'fill-gray-600 dark:fill-gray-400'}`}
              >
                {msg.note}
              </text>
            </g>
          );
        const from = x(msg.from);
        const to = x(msg.to);
        const direction = Math.sign(to - from);
        // A step inside one actor is a small loop, towards the side with room.
        const side = msg.from === actors.length - 1 ? -1 : 1;
        const path = direction
          ? `M${from + direction * 3} ${y} H${to - direction * 3}`
          : `M${from} ${y - 14} h${side * 22} v14 h${side * -19}`;
        return (
          <g key={i} className={group}>
            <path
              d={path}
              fill="none"
              strokeWidth={current ? 2.5 : 1.5}
              strokeDasharray={msg.dashed ? '5 4' : undefined}
              markerEnd={`url(#${marker})`}
              className={
                current
                  ? 'stroke-blue-600 dark:stroke-blue-400'
                  : 'stroke-gray-600 dark:stroke-gray-300'
              }
            />
            <text
              x={direction ? (from + to) / 2 : from + side * 28}
              y={direction ? y - 6 : y - 3}
              textAnchor={direction ? 'middle' : side > 0 ? 'start' : 'end'}
              strokeWidth={4}
              paintOrder="stroke"
              className={`text-[11px] stroke-white dark:stroke-gray-900 ${current ? 'fill-blue-700 dark:fill-blue-300 font-semibold' : 'fill-gray-800 dark:fill-gray-200'}`}
            >
              {msg.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
