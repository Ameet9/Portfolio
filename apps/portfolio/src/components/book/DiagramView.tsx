import { Suspense, lazy, useEffect, useState } from 'react';
import type { Diagram } from '../../data/book/types';
import GraphView from './GraphView';
import SeqView from './SeqView';
import RingView from './RingView';
import { BitsView, PanelsView, SchemaView, StackView } from './StaticViews';
import { nodeStyles } from './nodeStyles';
import { describeMsg } from './seq';
import type { LaidOutNode } from './graphLayout';
import { button, card, muted } from './ui';

const Widget = lazy(() => import('./widgets'));

const typicalStepTime = 2600;

export default function DiagramView({ diagram }: { diagram: Diagram }) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [node, setNode] = useState<LaidOutNode | null>(null);

  // Only graphs with numbered edges and sequences can be stepped through.
  const steps =
    diagram.kind === 'seq'
      ? diagram.msgs.map((m) => describeMsg(m, diagram.actors))
      : diagram.kind === 'graph' && diagram.walk.length > 1
        ? diagram.walk
        : [];

  useEffect(() => {
    if (!playing) return;
    if (step >= steps.length) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setStep(step + 1), step === 0 ? 0 : typicalStepTime);
    return () => clearTimeout(timer);
  }, [playing, step, steps.length]);

  const go = (next: number) => {
    setPlaying(false);
    setStep(next);
  };

  const links =
    node && diagram.kind === 'graph' ? describeLinks(node, diagram.nodes, diagram.edges) : [];

  return (
    <figure className={`${card} overflow-hidden my-6`}>
      <figcaption className="px-4 py-3 bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-800">
        <span className="font-semibold">{diagram.title}</span>
        <span className={`block text-xs ${muted}`}>
          {diagram.figs.length
            ? /^M/.test(diagram.figs[0])
              ? 'Based on the map that opens this chapter in the book'
              : `Redrawn from book figure ${diagram.figs.join(', ')}`
            : 'Added by this course'}
        </span>
      </figcaption>

      <div className="p-4 overflow-x-auto bg-white dark:bg-gray-900">
        {diagram.kind === 'graph' && (
          <GraphView
            diagram={diagram}
            step={step}
            selected={node?.id ?? null}
            onSelect={(n) => setNode(node?.id === n.id ? null : n)}
          />
        )}
        {diagram.kind === 'seq' && <SeqView diagram={diagram} step={step} />}
        {diagram.kind === 'ring' && <RingView diagram={diagram} />}
        {diagram.kind === 'panels' && <PanelsView diagram={diagram} />}
        {diagram.kind === 'bits' && <BitsView diagram={diagram} />}
        {diagram.kind === 'schema' && <SchemaView diagram={diagram} />}
        {diagram.kind === 'stack' && <StackView diagram={diagram} />}
        {diagram.kind === 'widget' && (
          <Suspense fallback={<p className={`text-sm ${muted}`}>Loading…</p>}>
            <Widget id={diagram.widget} />
          </Suspense>
        )}
      </div>

      {diagram.kind === 'graph' && (
        <div
          className="px-4 py-2 text-sm border-t border-gray-200 dark:border-gray-800"
          aria-live="polite"
        >
          {node ? (
            <>
              <p>
                <strong>{node.label}</strong>{' '}
                <span className={muted}>({nodeStyles[node.type].name})</span>:{' '}
                {node.info ?? nodeStyles[node.type].info}
              </p>
              {links.length > 0 && <p className={muted}>{links.join(' · ')}</p>}
            </>
          ) : (
            <p className={muted}>Select a box to see what it does.</p>
          )}
        </div>
      )}

      <div className="px-4 py-3 border-t border-gray-200 dark:border-gray-800 space-y-3">
        {steps.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={button}
              onClick={() => {
                if (playing) return setPlaying(false);
                if (step >= steps.length) setStep(0);
                setPlaying(true);
              }}
            >
              {playing ? 'Pause' : 'Play steps'}
            </button>
            <button
              type="button"
              className={button}
              disabled={step === 0}
              onClick={() => go(step - 1)}
            >
              Back
            </button>
            <button
              type="button"
              className={button}
              disabled={step >= steps.length}
              onClick={() => go(step + 1)}
            >
              Next
            </button>
            {step > 0 && (
              <button type="button" className={button} onClick={() => go(0)}>
                Show all
              </button>
            )}
            <span className={`text-sm ${muted}`}>
              {step ? `Step ${step} of ${steps.length}` : `${steps.length} steps`}
            </span>
          </div>
        )}
        {step > 0 && (
          <p className="text-sm font-medium" aria-live="polite">
            {steps[step - 1]}
          </p>
        )}
        <Walk diagram={diagram} step={step} onStep={go} />
      </div>
    </figure>
  );
}

function Walk({
  diagram,
  step,
  onStep,
}: {
  diagram: Diagram;
  step: number;
  onStep: (step: number) => void;
}) {
  if (diagram.walk.length === 1 || diagram.kind === 'seq')
    return <p className="text-sm">{diagram.walk.join(' ')}</p>;
  const clickable = diagram.kind === 'graph';
  return (
    <ol className="text-sm space-y-0.5 list-decimal pl-6">
      {diagram.walk.map((text, i) => (
        <li
          key={i}
          className={step === i + 1 ? 'font-medium text-blue-700 dark:text-blue-300' : ''}
        >
          {clickable ? (
            <button
              type="button"
              onClick={() => onStep(step === i + 1 ? 0 : i + 1)}
              className="text-left align-top cursor-pointer hover:underline py-0.5"
            >
              {text}
            </button>
          ) : (
            text
          )}
        </li>
      ))}
    </ol>
  );
}

/** "Sends to X", "Receives from Y" for the selected node. */
function describeLinks(node: LaidOutNode, nodes: string[], edges: string[]) {
  const label = new Map(nodes.map((n) => n.split('|')).map(([id, name]) => [id, name]));
  const sends = new Set<string>();
  const receives = new Set<string>();
  const linked = new Set<string>();
  for (const edge of edges) {
    const [, a, kind, b] = /^([^>~=-]+)([>~=-])([^|]+)/.exec(edge)!;
    if (a !== node.id && b !== node.id) continue;
    const other = label.get(a === node.id ? b : a)!;
    if (kind === '=' || kind === '-') linked.add(other);
    else (a === node.id ? sends : receives).add(other);
  }
  return [
    sends.size ? `Goes to: ${[...sends].join(', ')}` : '',
    receives.size ? `Comes from: ${[...receives].join(', ')}` : '',
    linked.size ? `Connected with: ${[...linked].join(', ')}` : '',
  ].filter(Boolean);
}
