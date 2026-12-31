import { useId, useMemo } from 'react';
import type { GraphDiagram } from '../../data/book/types';
import { NODE_H, NODE_W, layoutGraph, textWidth, type LaidOutNode } from './graphLayout';
import { nodeStyles } from './nodeStyles';

function NodeShape({ node, active }: { node: LaidOutNode; active: boolean }) {
  const style = nodeStyles[node.type];
  const x = node.x - NODE_W / 2;
  const y = node.y - NODE_H / 2;
  const cls = `${style.box} ${active ? 'stroke-[3]' : 'stroke-[1.5]'}`;
  switch (style.shape) {
    case 'cylinder':
      return (
        <g className={cls}>
          <path
            d={`M${x} ${y + 7} V${y + NODE_H - 7} A${NODE_W / 2} 7 0 0 0 ${x + NODE_W} ${y + NODE_H - 7} V${y + 7}`}
          />
          <ellipse cx={node.x} cy={y + 7} rx={NODE_W / 2} ry={7} />
        </g>
      );
    case 'hex':
      return (
        <polygon
          className={cls}
          points={`${x + 10},${y} ${x + NODE_W - 10},${y} ${x + NODE_W},${node.y} ${x + NODE_W - 10},${y + NODE_H} ${x + 10},${y + NODE_H} ${x},${node.y}`}
        />
      );
    case 'stack':
      return (
        <g className={cls}>
          <rect x={x + 5} y={y - 4} width={NODE_W - 10} height={12} rx={4} />
          <rect x={x} y={y} width={NODE_W} height={NODE_H} rx={8} />
        </g>
      );
    case 'queue':
      return (
        <g className={cls}>
          <rect x={x} y={y} width={NODE_W} height={NODE_H} rx={4} />
          <path
            d={`M${x + 6} ${y + 1} V${y + NODE_H - 1} M${x + NODE_W - 6} ${y + 1} V${y + NODE_H - 1}`}
          />
        </g>
      );
    default:
      return (
        <rect
          className={cls}
          x={x}
          y={y}
          width={NODE_W}
          height={NODE_H}
          rx={style.shape === 'pill' ? NODE_H / 2 : style.shape === 'cloud' ? 16 : 8}
          strokeDasharray={style.shape === 'cloud' ? '5 3' : undefined}
        />
      );
  }
}

interface Props {
  diagram: GraphDiagram;
  /** 0 shows everything, n highlights the edges of step n. */
  step: number;
  selected: string | null;
  onSelect: (node: LaidOutNode) => void;
}

export default function GraphView({ diagram, step, selected, onSelect }: Props) {
  const layout = useMemo(() => layoutGraph(diagram), [diagram]);
  const marker = useId();
  const usedInStep = new Set(
    layout.edges.filter((e) => e.step === step).flatMap((e) => [e.from.id, e.to.id]),
  );
  const dimming = step > 0 && usedInStep.size > 0;
  const showBadges = new Set(layout.edges.map((e) => e.step).filter(Boolean)).size > 1;

  return (
    <svg
      viewBox={`0 0 ${layout.width.toFixed(0)} ${layout.height.toFixed(0)}`}
      style={{ width: layout.width, minWidth: Math.min(layout.width, layout.width * 0.72) }}
      className="block mx-auto max-w-full h-auto select-none"
      role="group"
      aria-label={`Diagram: ${diagram.title}`}
    >
      <defs>
        {(['idle', 'on'] as const).map((state) => (
          <marker
            key={state}
            id={`${marker}-${state}`}
            viewBox="0 0 10 10"
            refX={9}
            refY={5}
            markerWidth={7}
            markerHeight={7}
            orient="auto-start-reverse"
          >
            <path
              d="M0 0 L10 5 L0 10 z"
              className={
                state === 'on'
                  ? 'fill-blue-600 dark:fill-blue-400'
                  : 'fill-gray-500 dark:fill-gray-400'
              }
            />
          </marker>
        ))}
      </defs>

      {layout.groups.map((g) => (
        <g key={g.label + g.x}>
          <rect
            x={g.x}
            y={g.y}
            width={g.w}
            height={g.h}
            rx={12}
            className="fill-transparent stroke-gray-400 dark:stroke-gray-600"
            strokeDasharray="6 4"
          />
        </g>
      ))}

      {layout.edges.map((e) => {
        const on = dimming && e.step === step;
        const arrow = `url(#${marker}-${on ? 'on' : 'idle'})`;
        return (
          <path
            key={e.key}
            d={e.path}
            fill="none"
            strokeWidth={on ? 2.5 : 1.5}
            strokeDasharray={e.dashed ? '5 4' : undefined}
            markerEnd={e.endArrow ? arrow : undefined}
            markerStart={e.startArrow ? arrow : undefined}
            className={
              on
                ? 'stroke-blue-600 dark:stroke-blue-400'
                : `stroke-gray-500 dark:stroke-gray-400 ${dimming ? 'opacity-25' : ''}`
            }
          />
        );
      })}

      {layout.groups.map((g) => (
        <g key={g.label + g.x} className="pointer-events-none">
          <text
            x={g.titleX}
            y={g.y + 13}
            className="fill-gray-600 dark:fill-gray-400 text-[11px] font-semibold"
          >
            {g.label}
          </text>
        </g>
      ))}

      {layout.nodes.map((n) => {
        const cylinder = nodeStyles[n.type].shape === 'cylinder';
        const small = n.lines.length > (cylinder ? 2 : 3) || n.lines.some((l) => l.length > 15);
        const faded = dimming && !usedInStep.has(n.id) && selected !== n.id;
        return (
          <g
            key={n.id}
            role="button"
            tabIndex={0}
            aria-pressed={selected === n.id}
            aria-label={`${n.label}. Show what it does`}
            onClick={() => onSelect(n)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onSelect(n);
              }
            }}
            className={`cursor-pointer focus:outline-none group ${faded ? 'opacity-40' : ''}`}
          >
            <rect
              x={n.x - NODE_W / 2 - 4}
              y={n.y - NODE_H / 2 - 6}
              width={NODE_W + 8}
              height={NODE_H + 12}
              rx={10}
              className="fill-transparent stroke-transparent group-focus-visible:stroke-blue-500 stroke-2"
            />
            <NodeShape node={n} active={selected === n.id} />
            <text
              x={n.x}
              textAnchor="middle"
              className={`fill-gray-900 dark:fill-gray-100 font-medium ${small ? 'text-[10px]' : 'text-[12px]'}`}
            >
              {n.lines.map((line, i) => {
                const height = small ? 11 : 13.5;
                const drop = cylinder ? 6 : 0;
                return (
                  <tspan
                    key={i}
                    x={n.x}
                    y={n.y + 4 + drop + (i - (n.lines.length - 1) / 2) * height}
                  >
                    {line}
                  </tspan>
                );
              })}
            </text>
          </g>
        );
      })}

      {layout.edges.map((e) => {
        if (!e.label.length && !(showBadges && e.step)) return null;
        const on = dimming && e.step === step;
        const badge = showBadges && e.step > 0;
        const widest = Math.max(0, ...e.label.map(textWidth));
        const height = e.label.length * 13 + 2;
        const badgeX = e.label.length ? e.labelAt.x - widest / 2 - 12 : e.labelAt.x;
        return (
          <g key={e.key} className={`pointer-events-none ${dimming && !on ? 'opacity-30' : ''}`}>
            {e.label.length > 0 && (
              <>
                <rect
                  x={e.labelAt.x - widest / 2 - 2}
                  y={e.labelAt.y - height / 2}
                  width={widest + 4}
                  height={height}
                  className="fill-white dark:fill-gray-900"
                />
                <text textAnchor="middle" className="fill-gray-700 dark:fill-gray-200 text-[11px]">
                  {e.label.map((line, i) => (
                    <tspan
                      key={i}
                      x={e.labelAt.x}
                      y={e.labelAt.y + 4 + (i - (e.label.length - 1) / 2) * 13}
                    >
                      {line}
                    </tspan>
                  ))}
                </text>
              </>
            )}
            {badge && (
              <>
                <circle
                  cx={badgeX}
                  cy={e.labelAt.y}
                  r={8}
                  className={
                    on ? 'fill-blue-600 dark:fill-blue-500' : 'fill-gray-600 dark:fill-gray-300'
                  }
                />
                <text
                  x={badgeX}
                  y={e.labelAt.y + 3.5}
                  textAnchor="middle"
                  className={`text-[10px] font-bold ${on ? 'fill-white' : 'fill-white dark:fill-gray-900'}`}
                >
                  {e.step}
                </text>
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}
