import type { ReactElement } from 'react';
import type { WidgetId } from '../../../data/book/types';
import { CapWidget, QuorumWidget } from './consistency';
import { Base62Widget, SnowflakeWidget } from './ids';
import { EstimatorWidget, LatencyWidget } from './numbers';
import { TokenBucketWidget, WindowCompareWidget } from './rateLimit';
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
};

export default function Widget({ id }: { id: WidgetId }) {
  const Component = widgets[id];
  return <Component />;
}
