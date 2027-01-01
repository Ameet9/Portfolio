import { useState } from 'react';
import type {
  BitsDiagram,
  PanelsDiagram,
  SchemaDiagram,
  StackDiagram,
} from '../../data/book/types';
import { card, muted } from './ui';

const tones = {
  good: 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50',
  bad: 'border-red-500 bg-red-50 dark:bg-red-950/50',
  info: 'border-blue-500 bg-blue-50 dark:bg-blue-950/50',
  none: 'border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900',
};

export function PanelsView({ diagram }: { diagram: PanelsDiagram }) {
  return (
    <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))]">
      {diagram.panels.map((panel, i) => (
        <div key={i} className={`rounded-lg border-t-4 border p-3 ${tones[panel.tone ?? 'none']}`}>
          <p className="font-semibold text-sm mb-1.5">{panel.title}</p>
          <ul className="space-y-1 text-sm">
            {panel.lines.map((line, k) => (
              <li key={k} className="break-words">
                {line}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

const bitColors = [
  'bg-gray-500',
  'bg-blue-600',
  'bg-emerald-700',
  'bg-purple-600',
  'bg-rose-600',
  'bg-cyan-700',
];

export function BitsView({ diagram }: { diagram: BitsDiagram }) {
  const [active, setActive] = useState(1);
  const fields = diagram.fields.map((text) => {
    const [bits, name, info] = text.split('|');
    return { bits: Number(bits), name, info };
  });
  const field = fields[active] ?? fields[0];
  const unit = diagram.unit ?? 'bit';
  return (
    <div>
      <div className="flex gap-1">
        {fields.map((f, i) => (
          <button
            key={f.name}
            type="button"
            onClick={() => setActive(i)}
            aria-pressed={i === active}
            // Square root keeps the one-bit field wide enough to tap.
            style={{ flexGrow: Math.sqrt(f.bits), flexBasis: 0 }}
            className={`min-w-0 rounded-md py-3 px-0.5 text-white cursor-pointer ${bitColors[i % bitColors.length]} ${i === active ? 'ring-2 ring-offset-2 ring-blue-500 dark:ring-offset-gray-900' : 'opacity-85 hover:opacity-100'}`}
          >
            <span className="block text-sm font-bold">{f.bits}</span>
            <span className="block text-[11px] truncate">{f.name}</span>
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm" aria-live="polite">
        <strong>
          {field.name}, {field.bits} {field.bits === 1 ? unit : `${unit}s`}:
        </strong>{' '}
        {field.info}
      </p>
    </div>
  );
}

export function SchemaView({ diagram }: { diagram: SchemaDiagram }) {
  return (
    <div>
      <div className="grid gap-4 items-start grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))]">
        {diagram.tables.map((table) => (
          <div key={table.name} className={`${card} overflow-hidden bg-white dark:bg-gray-900`}>
            <p className="px-3 py-2 bg-blue-700 text-white text-sm font-semibold">{table.name}</p>
            <ul className="text-sm divide-y divide-gray-100 dark:divide-gray-800">
              {table.fields.map((text) => {
                const isKey = text.startsWith('*');
                const [name, type] = text.replace('*', '').split(': ');
                return (
                  <li key={text} className="flex justify-between gap-3 px-3 py-1.5">
                    <span className={isKey ? 'font-semibold' : ''}>
                      {name}
                      {isKey && (
                        <span className="ml-1.5 text-[10px] px-1 rounded bg-amber-100 text-amber-900 dark:bg-amber-900 dark:text-amber-100">
                          key
                        </span>
                      )}
                    </span>
                    <span className={muted}>{type}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {diagram.relations && (
        <ul className={`mt-3 text-sm list-disc pl-5 space-y-0.5 ${muted}`}>
          {diagram.relations.map((relation) => (
            <li key={relation}>{relation}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function StackView({ diagram }: { diagram: StackDiagram }) {
  const highest = Math.max(...diagram.cols.map(([, ok, dropped]) => ok + dropped));
  const asBlocks = highest <= 12;
  const hasDropped = diagram.cols.some(([, , dropped]) => dropped > 0);
  return (
    <div>
      <div className="overflow-x-auto">
        <div className="flex items-end justify-center gap-3 min-w-fit px-2">
          {diagram.cols.map(([label, ok, dropped]) => (
            <div key={label} className="flex flex-col items-center gap-1 text-xs">
              {asBlocks ? (
                <div className="flex flex-col gap-1" aria-hidden="true">
                  {Array.from({ length: dropped }, (_, i) => (
                    <span
                      key={`d${i}`}
                      className="block w-12 h-5 rounded-sm border-2 border-dashed border-red-500"
                    />
                  ))}
                  {Array.from({ length: ok }, (_, i) => (
                    <span key={i} className="block w-12 h-5 rounded-sm bg-emerald-600" />
                  ))}
                </div>
              ) : (
                <>
                  <span>{ok}</span>
                  <span
                    className="block w-9 rounded-t-sm bg-blue-600"
                    style={{ height: Math.max(3, (ok / highest) * 130) }}
                    aria-hidden="true"
                  />
                </>
              )}
              <span className={muted}>{label}</span>
              {asBlocks && (
                <span className="sr-only">
                  {ok} accepted, {dropped} dropped
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
      {(diagram.limit || hasDropped) && (
        <p className="mt-3 text-center text-sm">
          {diagram.limit}
          {hasDropped && <span className={muted}> · green = accepted, dashed red = dropped</span>}
        </p>
      )}
    </div>
  );
}
