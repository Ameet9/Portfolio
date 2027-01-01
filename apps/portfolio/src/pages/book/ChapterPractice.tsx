import Inline from '../../components/book/Inline';
import { card, link } from '../../components/book/ui';
import type { Practice } from '../../data/book/types';

export function Assignments({ items }: { items: Practice['assignments'] }) {
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {items.map((item) => (
        <li key={item.title} className={`${card} p-4 text-sm space-y-2`}>
          <p className="font-semibold text-base">{item.title}</p>
          <p>
            <Inline text={item.task} />
          </p>
          <details>
            <summary className="cursor-pointer font-medium">Show a hint</summary>
            <p className="mt-1">
              <Inline text={item.hint} />
            </p>
          </details>
        </li>
      ))}
    </ul>
  );
}

export function QuickPoints({ items }: { items: string[] }) {
  return (
    <ul className="list-disc pl-6 space-y-1.5">
      {items.map((item) => (
        <li key={item}>
          <Inline text={item} />
        </li>
      ))}
    </ul>
  );
}

export function References({ items }: { items: Practice['references'] }) {
  return (
    <ul className="list-disc pl-6 space-y-1 text-sm">
      {items.map(([title, url]) => (
        <li key={title}>
          {url ? (
            <a href={url} target="_blank" rel="noopener noreferrer" className={link}>
              {title}
            </a>
          ) : (
            title
          )}
        </li>
      ))}
    </ul>
  );
}
