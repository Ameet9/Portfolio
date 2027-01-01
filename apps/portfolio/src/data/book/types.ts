/**
 * Content schema for the system design book course.
 *
 * Course metadata (course.ts) is small and always loaded. Everything else is
 * split per chapter into lessons.ts, diagrams.ts and practice.ts, and is loaded
 * on demand by load.ts.
 */

export interface LessonMeta {
  id: string;
  title: string;
  /** First and last PDF page this lesson covers. */
  pages: [number, number];
}

export interface ChapterMeta {
  id: string;
  /** Chapter number in the book. 0 is the foreword. */
  number: number;
  title: string;
  summary: string;
  lessons: LessonMeta[];
}

/** One piece of the "from the book" section. A plain string is a paragraph. */
export type Block =
  | string
  | { h: string }
  | { ul: string[] }
  | { ol: string[] }
  | { table: { caption?: string; asset?: string; head: string[]; rows: string[][] } }
  | { code: string; caption?: string; asset?: string }
  /** Id of a diagram in the same chapter. */
  | { fig: string }
  /** Two diagrams behind a before/after switch. */
  | { compare: [before: string, after: string] }
  /** A correction or caveat added by this course, not stated in the book. */
  | { note: string }
  /** Clarifying questions: [candidate asks, interviewer answers]. */
  | { qa: [string, string][] };

export type InterviewLevel = 'basic' | 'intermediate' | 'advanced' | 'scenario' | 'practical';

export interface LessonContent {
  concept: Block[];
  easy: string;
  hinglish: string;
  examples: { beginner: string; realWorld: string; industry: string; situation: string };
  use: {
    why: string;
    where: string;
    when: string;
    avoid: string;
    pros: string[];
    cons: string[];
    mistakes: string[];
  };
  interview: [level: InterviewLevel, question: string, answer: string][];
  key: string[];
}

interface DiagramBase {
  id: string;
  title: string;
  /** Book figures this diagram stands in for, e.g. "1-5". */
  figs: string[];
  /** Step-by-step explanation. Step n highlights edges numbered n. */
  walk: string[];
}

/**
 * Boxes and arrows on a grid.
 * - node:  "id|Label|col,row|type|optional explanation"
 * - edge:  "a>b|label|step" with > solid, ~ dashed, = two-way, - no arrow
 * - group: "Label|col1,row1,col2,row2"
 */
export interface GraphDiagram extends DiagramBase {
  kind: 'graph';
  nodes: string[];
  edges: string[];
  groups?: string[];
}

/** Sequence diagram. msg: "0>1|label" (solid), "0~1|label" (dashed) or "--note". */
export interface SequenceDiagram extends DiagramBase {
  kind: 'seq';
  actors: string[];
  msgs: string[];
}

/** Hash ring. point: "label|degrees|server|key". move: "k0>s0" or "k0~s0". */
export interface RingDiagram extends DiagramBase {
  kind: 'ring';
  points: string[];
  moves?: string[];
  /** Highlighted clockwise arc: "fromDegrees,toDegrees|label". */
  arcs?: string[];
}

export interface PanelsDiagram extends DiagramBase {
  kind: 'panels';
  panels: { title: string; lines: string[]; tone?: 'good' | 'bad' | 'info' }[];
}

/** Bit or byte layout. field: "size|name|explanation". */
export interface BitsDiagram extends DiagramBase {
  kind: 'bits';
  unit?: 'byte';
  fields: string[];
}

export interface SchemaDiagram extends DiagramBase {
  kind: 'schema';
  tables: { name: string; fields: string[] }[];
  relations?: string[];
}

/** Columns of stacked request blocks: [label, accepted, dropped]. */
export interface StackDiagram extends DiagramBase {
  kind: 'stack';
  cols: [string, number, number][];
  limit: string;
}

export type WidgetId =
  | 'latency'
  | 'token-bucket'
  | 'window-compare'
  | 'hash-ring'
  | 'cap'
  | 'quorum'
  | 'snowflake'
  | 'base62'
  | 'trie'
  | 'estimator'
  | 'fan-out'
  | 'percentiles'
  | 'tail'
  | 'lsm'
  | 'rebalance'
  | 'isolation'
  | 'lamport'
  | 'windows'
  | 'two-phase';

export interface WidgetDiagram extends DiagramBase {
  kind: 'widget';
  widget: WidgetId;
}

export type Diagram =
  | GraphDiagram
  | SequenceDiagram
  | RingDiagram
  | PanelsDiagram
  | BitsDiagram
  | SchemaDiagram
  | StackDiagram
  | WidgetDiagram;

/** `lesson` links each question to a lesson, which is how weak topics are found. */
export type Question = { lesson: string; q: string; why: string } & (
  | { t: 'mcq' | 'scenario'; o: string[]; a: number }
  | { t: 'tf'; a: boolean }
  /** `a` lists every accepted answer. */
  | { t: 'blank'; a: string[] }
  | { t: 'match'; pairs: [string, string][] }
  /** `items` are listed in the correct order. */
  | { t: 'order'; items: string[] }
);

export interface Practice {
  quiz: Question[];
  flashcards: [term: string, definition: string][];
  revision: string[];
  assignments: { title: string; task: string; hint: string }[];
  references: [title: string, url?: string][];
}

/** A small JavaScript exercise that runs in the browser. */
export interface CodeLab {
  title: string;
  task: string;
  code: string;
}

export interface ChapterContent {
  lessons: Record<string, LessonContent>;
  diagrams: Diagram[];
  practice: Practice;
}
