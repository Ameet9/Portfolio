import type { ReactElement } from 'react';
import type { WidgetId } from '../../../data/book/types';
import { CapWidget, QuorumWidget } from './consistency';
import { Base62Widget, SnowflakeWidget } from './ids';
import { EstimatorWidget, LatencyWidget } from './numbers';
import { TokenBucketWidget, WindowCompareWidget } from './rateLimit';
import { FanOutWidget, PercentileWidget, TailWidget } from './load';
import { IsolationWidget, LamportWidget, TwoPhaseWidget } from './coordination';
import { LsmWidget, RebalanceWidget, WindowsWidget } from './storage';
import HashRingWidget from './HashRingWidget';
import TrieWidget from './TrieWidget';

const widgets: Record<WidgetId, () => ReactElement> = {
  latency: LatencyWidget,
  estimator: EstimatorWidget,
  'token-bucket': TokenBucketWidget,
  'window-compare': WindowCompareWidget,
  'hash-ring': HashRingWidget,
  cap: CapWidget,
  quorum: QuorumWidget,
  snowflake: SnowflakeWidget,
  base62: Base62Widget,
  trie: TrieWidget,
  'fan-out': FanOutWidget,
  percentiles: PercentileWidget,
  tail: TailWidget,
  lsm: LsmWidget,
  rebalance: RebalanceWidget,
  isolation: IsolationWidget,
  lamport: LamportWidget,
  windows: WindowsWidget,
  'two-phase': TwoPhaseWidget,
};

export default function Widget({ id }: { id: WidgetId }) {
  const Component = widgets[id];
  return <Component />;
}
