export type SeqMsg =
  { note: string } | { note?: undefined; from: number; to: number; dashed: boolean; label: string };

export function parseMsg(text: string): SeqMsg {
  if (text.startsWith('--')) return { note: text.slice(2) };
  const match = /^(\d+)([>~])(\d+)\|(.*)$/.exec(text);
  if (!match) throw new Error(`Bad sequence message: ${text}`);
  return {
    from: Number(match[1]),
    to: Number(match[3]),
    dashed: match[2] === '~',
    label: match[4],
  };
}

/** One sentence per message, used for step-by-step playback. */
export function describeMsg(text: string, actors: string[]): string {
  const msg = parseMsg(text);
  if (msg.note !== undefined) return msg.note[0].toUpperCase() + msg.note.slice(1) + '.';
  return `${actors[msg.from]} → ${actors[msg.to]}: ${msg.label}`;
}
