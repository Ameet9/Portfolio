import { Type } from '@angular/core';
import { StatsWidgetComponent, TodoWidgetComponent, WeatherWidgetComponent } from './widgets';
import { WidgetBase } from './widget.base';

export interface WidgetConfig {
  id: string;
  type: string;
  inputs: Record<string, unknown>;
}

/** type string -> component class. The layout is DATA; this map is the only place classes are named. */
export const WIDGET_REGISTRY: Readonly<Record<string, Type<WidgetBase>>> = {
  stats: StatsWidgetComponent,
  todo: TodoWidgetComponent,
  weather: WeatherWidgetComponent,
};

export const DEFAULT_LAYOUT: WidgetConfig[] = [
  { id: 'w1', type: 'stats', inputs: { title: 'Active users', value: 42 } },
  { id: 'w2', type: 'todo', inputs: { title: 'To-do', items: ['Write tests', 'Ship it'] } },
  { id: 'w3', type: 'weather', inputs: { title: 'Weather', city: 'Pune', tempC: 29, summary: 'clear' } },
];

export const STORAGE_KEY = 'widget-dashboard.layout.v1';

/**
 * Parse persisted layout defensively: localStorage is user-editable input, so unknown types,
 * wrong shapes and duplicate ids are dropped instead of being trusted.
 */
export function parseLayout(raw: string | null): WidgetConfig[] | null {
  if (raw === null) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(data)) return null;
  const seen = new Set<string>();
  const out: WidgetConfig[] = [];
  for (const item of data) {
    if (typeof item !== 'object' || item === null) continue;
    const { id, type, inputs } = item as Record<string, unknown>;
    if (typeof id !== 'string' || seen.has(id)) continue;
    if (typeof type !== 'string' || !Object.hasOwn(WIDGET_REGISTRY, type)) continue;
    if (typeof inputs !== 'object' || inputs === null || Array.isArray(inputs)) continue;
    seen.add(id);
    out.push({ id, type, inputs: inputs as Record<string, unknown> });
  }
  return out;
}
