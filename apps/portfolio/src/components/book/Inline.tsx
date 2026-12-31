import { Fragment } from 'react';

/** Renders the two inline marks used in lesson text: **bold** and `code`. */
export default function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.length > 4)
          return (
            <strong key={i} className="font-semibold text-gray-900 dark:text-gray-100">
              {part.slice(2, -2)}
            </strong>
          );
        if (part.startsWith('`') && part.length > 2)
          return (
            <code
              key={i}
              className="px-1 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-[0.88em] break-words"
            >
              {part.slice(1, -1)}
            </code>
          );
        return <Fragment key={i}>{part}</Fragment>;
      })}
    </>
  );
}
