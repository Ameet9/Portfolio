import { useCallback, useState } from 'react'
import { fetchWidget, WIDGET_IDS, type BehaviourMap, type WidgetData, type WidgetId } from '../lib/api'
import { createResource, type Resource } from '../lib/resource'
import { Panel } from './Panel'
import { ActiveUsers, LatestOrders, Revenue, SystemHealth } from './Widgets'

type Resources = { [K in WidgetId]: Resource<WidgetData[K]> }

const TITLES: Record<WidgetId, string> = { revenue: 'Revenue', users: 'Active users', orders: 'Latest orders', health: 'System health' }

/**
 * render-as-you-fetch: every fetch starts HERE, once, before any child renders, so they run in parallel.
 * (fetch-on-render would start each fetch only when its component first renders: nested widgets would
 * form a waterfall.) The lazy useState initializer runs once per mount, not once per render.
 */
export function Dashboard({ behaviour = {} }: { behaviour?: BehaviourMap }) {
  const start = useCallback(<K extends WidgetId>(id: K) => createResource(() => fetchWidget(id, behaviour)), [behaviour])
  const [res, setRes] = useState<Resources>(() => ({
    revenue: start('revenue'),
    users: start('users'),
    orders: start('orders'),
    health: start('health'),
  }))
  // Retry replaces ONE resource (a new promise); the other three keep theirs untouched.
  const retry = (id: WidgetId) => setRes((r) => ({ ...r, [id]: start(id) }))

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
      {WIDGET_IDS.map((id) => (
        <Panel key={id} title={TITLES[id]} onRetry={() => retry(id)}>
          {id === 'revenue' && <Revenue resource={res.revenue} />}
          {id === 'users' && <ActiveUsers resource={res.users} />}
          {id === 'orders' && <LatestOrders resource={res.orders} />}
          {id === 'health' && <SystemHealth resource={res.health} />}
        </Panel>
      ))}
    </div>
  )
}
