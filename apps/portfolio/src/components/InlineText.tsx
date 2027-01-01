import type { ReactNode } from 'react';

const INLINE = /(`[^`]+`|\*\*.+?\*\*|\*[^*\s](?:[^*]*[^*\s])?\*)/;

/** Renders **bold**, *italic* and `code` inside a line of text. */
export default function InlineText({ text }: { text: string }): ReactNode {
  return text.split(INLINE).map((part, i) => {
    if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={i} className="px-1 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-[0.9em] font-mono break-words">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold text-gray-900 dark:text-white">
          <InlineText text={part.slice(2, -2)} />
        </strong>
      );
    }
    if (part.length > 2 && part.startsWith('*') && part.endsWith('*')) {
      return <em key={i}><InlineText text={part.slice(1, -1)} /></em>;
    }
    return part;
  });
}
