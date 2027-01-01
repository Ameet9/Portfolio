// Renders the small Markdown subset used by interview answers: paragraphs, lists, tables,
// fenced code, **bold**, *italic* and `code`. Output is React elements, never raw HTML.
import type { ReactNode } from 'react';
import InlineText from './InlineText';

const FENCE = /^\s*```/;
const ITEM = /^(\s*)([-•]|\d+[.)])\s+(.*)$/;
const TABLE_RULE = /^\|[\s:|-]+\|?\s*$/;

const cells = (row: string) =>
  row.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());

export default function AnswerText({ text }: { text: string }) {
  const lines = text.split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const key = i;

    if (FENCE.test(line)) {
      const indent = line.length - line.trimStart().length;
      const code: string[] = [];
      for (i++; i < lines.length && !FENCE.test(lines[i]); i++) {
        code.push(lines[i].slice(0, indent).trim() ? lines[i] : lines[i].slice(indent));
      }
      i++; // closing fence
      blocks.push(
        <pre key={key} tabIndex={0} className="p-3 rounded-lg bg-gray-900 text-gray-100 text-xs overflow-x-auto">
          <code>{code.join('\n')}</code>
        </pre>,
      );
      continue;
    }

    if (line.startsWith('|')) {
      const rows: string[] = [];
      for (; i < lines.length && lines[i].startsWith('|'); i++) rows.push(lines[i]);
      const [head, ...body] = rows.filter((row) => !TABLE_RULE.test(row)).map(cells);
      blocks.push(
        <div key={key} tabIndex={0} role="region" aria-label="Table" className="overflow-x-auto">
          <table className="w-full text-left border border-gray-200 dark:border-gray-800">
            <thead className="bg-gray-50 dark:bg-gray-800/40">
              <tr>{head.map((cell, c) => <th key={c} className="px-3 py-2 font-semibold"><InlineText text={cell} /></th>)}</tr>
            </thead>
            <tbody>
              {body.map((row, r) => (
                <tr key={r} className="border-t border-gray-200 dark:border-gray-800">
                  {row.map((cell, c) => <td key={c} className="px-3 py-2 align-top"><InlineText text={cell} /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    const item = ITEM.exec(line);
    if (item) {
      const [, indent, marker, content] = item;
      blocks.push(
        <div key={key} className={`flex gap-2 ${indent ? 'ml-6' : 'ml-1'}`}>
          <span className="shrink-0 text-gray-500 dark:text-gray-400">{/\d/.test(marker) ? marker : '•'}</span>
          <span className="min-w-0"><InlineText text={content} /></span>
        </div>,
      );
    } else if (line.trim()) {
      blocks.push(<p key={key} className="leading-relaxed"><InlineText text={line.trim()} /></p>);
    }
    i++;
  }

  return <div className="space-y-2 text-sm text-gray-700 dark:text-gray-300">{blocks}</div>;
}
