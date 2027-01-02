/** Dashboard model. Kept separate from widget-data.ts so the eager bundle does not drag in the widgets' generators. */
export type WidgetKind = 'chart' | 'table' | 'comments' | 'recs'
export type WidgetStatus = 'live' | 'stale' | 'error'

export interface WidgetSpec {
  id: string
  title: string
  kind: WidgetKind
  status: WidgetStatus
}

export const DEFAULT_WIDGETS: WidgetSpec[] = [
  { id: 'chart', title: 'Revenue (idle-loaded)', kind: 'chart', status: 'live' },
  { id: 'table', title: 'Accounts (load on click)', kind: 'table', status: 'stale' },
  { id: 'comments', title: 'Comments (on viewport)', kind: 'comments', status: 'live' },
  { id: 'recs', title: 'Recommendations (when enabled)', kind: 'recs', status: 'error' },
]
