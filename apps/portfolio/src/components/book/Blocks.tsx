import { useState } from 'react';
import type { Block, Diagram } from '../../data/book/types';
import DiagramView from './DiagramView';
import Inline from './Inline';
import { Choice } from './widgets/controls';
import { card, muted } from './ui';

/** The prefix keeps these apart from the ids of the lesson sections. */
export const headingId = (text: string) =>
  `c-${text}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export default function Blocks({ blocks, diagrams }: { blocks: Block[]; diagrams: Diagram[] }) {
  const find = (id: string) => diagrams.find((d) => d.id === id)!;
  return (
    <div className="space-y-4 leading-relaxed">
      {blocks.map((block, i) => {
        if (typeof block === 'string')
          return (
            <p key={i}>
              <Inline text={block} />
            </p>
          );
        if ('h' in block)
          return (
            <h3 key={i} id={headingId(block.h)} className="text-lg font-semibold pt-3 scroll-mt-24">
              {block.h}
            </h3>
          );
        if ('ul' in block || 'ol' in block) {
          const List = 'ul' in block ? 'ul' : 'ol';
          const items = 'ul' in block ? block.ul : block.ol;
          return (
            <List
              key={i}
              className={`pl-6 space-y-1.5 ${List === 'ul' ? 'list-disc' : 'list-decimal'}`}
            >
              {items.map((item, k) => (
                <li key={k}>
                  <Inline text={item} />
                </li>
              ))}
            </List>
          );
        }
        if ('table' in block)
          return (
            <figure key={i} className={`${card} overflow-hidden my-5`}>
              {block.table.caption && (
                <figcaption className="px-4 py-2 text-sm font-medium bg-gray-50 dark:bg-gray-800/50">
                  {block.table.caption}
                </figcaption>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left border-b border-gray-200 dark:border-gray-800">
                      {block.table.head.map((cell, k) => (
                        <th key={k} scope="col" className="px-4 py-2 font-semibold">
                          <Inline text={cell} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.table.rows.map((row, k) => (
                      <tr
                        key={k}
                        className="border-b last:border-0 border-gray-100 dark:border-gray-800/70"
                      >
                        {row.map((cell, c) => (
                          <td key={c} className="px-4 py-2 align-top">
                            <Inline text={cell} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </figure>
          );
        if ('code' in block)
          return (
            <figure key={i} className={`${card} overflow-hidden my-5`}>
              {block.caption && (
                <figcaption className="px-4 py-2 text-sm font-medium bg-gray-50 dark:bg-gray-800/50">
                  {block.caption}
                </figcaption>
              )}
              <pre className="p-4 text-sm overflow-x-auto" tabIndex={0}>
                <code>{block.code}</code>
              </pre>
            </figure>
          );
        if ('fig' in block) return <DiagramView key={i} diagram={find(block.fig)} />;
        if ('compare' in block)
          return (
            <BeforeAfter key={i} before={find(block.compare[0])} after={find(block.compare[1])} />
          );
        if ('note' in block)
          return (
            <aside
              key={i}
              className="border-l-4 border-amber-500 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 rounded-r-lg text-sm"
            >
              <strong>Course note, not in the book: </strong>
              <Inline text={block.note} />
            </aside>
          );
        return (
          <dl key={i} className={`${card} divide-y divide-gray-200 dark:divide-gray-800 text-sm`}>
            {block.qa.map(([question, answer], k) => (
              <div key={k} className="p-3 sm:grid sm:grid-cols-2 sm:gap-4">
                <dt>
                  <span className={`block text-xs ${muted}`}>Candidate</span>
                  <Inline text={question} />
                </dt>
                <dd className="mt-2 sm:mt-0">
                  <span className={`block text-xs ${muted}`}>Interviewer</span>
                  <Inline text={answer} />
                </dd>
              </div>
            ))}
          </dl>
        );
      })}
    </div>
  );
}

function BeforeAfter({ before, after }: { before: Diagram; after: Diagram }) {
  const [view, setView] = useState<'before' | 'after'>('before');
  const diagram = view === 'before' ? before : after;
  return (
    <div className="my-6">
      <Choice
        label="Compare the design"
        value={view}
        onChange={setView}
        options={[
          ['before', 'Before'],
          ['after', 'After'],
        ]}
      />
      <div className="-mt-3">
        <DiagramView key={diagram.id} diagram={diagram} />
      </div>
    </div>
  );
}
