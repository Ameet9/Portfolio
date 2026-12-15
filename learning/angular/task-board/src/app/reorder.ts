import { Task } from './task';

/**
 * Move the task at `view[from]` so it lands at `view[to]`'s place, and return the NEW full list.
 *
 * Why this exists: with a status filter and virtual scrolling, the index CDK reports is an index
 * into the visible (filtered) list, not into the full array. Splicing the full array at that
 * index would move the wrong task. Instead we anchor on the task currently at the target
 * position and put the moved task just before/after it in the full list. Hidden tasks keep their
 * relative order, and the filtered view afterwards equals a plain array-move of the view.
 *
 * Pure and non-mutating, so it is unit-testable without any drag events.
 */
export function moveTask(all: readonly Task[], view: readonly Task[], from: number, to: number): Task[] {
  const inRange = (i: number) => Number.isInteger(i) && i >= 0 && i < view.length;
  if (!inRange(from) || !inRange(to) || from === to) return [...all];
  const moved = view[from]!;
  const anchor = view[to]!;
  const rest = all.filter((t) => t.id !== moved.id);
  const at = rest.findIndex((t) => t.id === anchor.id);
  if (at < 0 || rest.length === all.length) return [...all];        // task not in `all`: refuse to guess
  rest.splice(from < to ? at + 1 : at, 0, moved);                   // moving down lands after, up lands before
  return rest;
}

/** Index into the logical list from an index into the currently rendered slice. */
export function toLogicalIndex(renderedStart: number, indexInRendered: number): number {
  return renderedStart + indexInRendered;
}

/** Re-apply a saved id order. Unknown ids are ignored; tasks missing from the saved order keep their place at the end. */
export function applyOrder(tasks: readonly Task[], savedIds: readonly number[] | null): Task[] {
  if (!savedIds) return [...tasks];
  const byId = new Map(tasks.map((t) => [t.id, t] as const));
  const seen = new Set<number>();
  const out: Task[] = [];
  for (const id of savedIds) {
    const t = byId.get(id);
    if (t && !seen.has(id)) { out.push(t); seen.add(id); }
  }
  for (const t of tasks) if (!seen.has(t.id)) out.push(t);
  return out;
}
