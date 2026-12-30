import type { Resource } from '../lib/resource'
import type { WidgetData } from '../lib/api'

// Each widget only calls resource.read(). Where the data comes from, and when the fetch started, is not its business.
export function Revenue({ resource }: { resource: Resource<WidgetData['revenue']> }) {
  const d = resource.read()
  return (
    <p>
      <strong>${d.total.toLocaleString('en-US')}</strong> ({d.change > 0 ? '+' : ''}
      {d.change}%)
    </p>
  )
}

export function ActiveUsers({ resource }: { resource: Resource<WidgetData['users']> }) {
  return (
    <p>
      <strong>{resource.read().active.toLocaleString('en-US')}</strong> online
    </p>
  )
}

export function LatestOrders({ resource }: { resource: Resource<WidgetData['orders']> }) {
  return (
    <ul>
      {resource.read().map((o) => (
        <li key={o.id}>
          {o.id}: ${o.amount}
        </li>
      ))}
    </ul>
  )
}

export function SystemHealth({ resource }: { resource: Resource<WidgetData['health']> }) {
  const d = resource.read()
  return (
    <p>
      <strong>{d.status}</strong> · {d.latencyMs} ms
    </p>
  )
}
