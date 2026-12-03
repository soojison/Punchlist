import type {
  DistressLevel, Effort, OrderStatus, Priority, Store,
} from '../domain/types';
import { storeLabel } from '../domain/orders';
import Badge, { type BadgeTone } from './Badge';

const STORE_TONE: Record<Store, BadgeTone> = {
  Amazon: 'amber',
  "Lowe's": 'blue',
  'Home Depot': 'orange',
  IKEA: 'yellow',
  Target: 'red',
  Wayfair: 'purple',
  'Local Hardware': 'emerald',
  Other: 'slate',
};
export function StoreBadge({ store, storeName }: { store: Store; storeName?: string }) {
  return <Badge tone={STORE_TONE[store]}>{storeLabel({ store, storeName })}</Badge>;
}

const EFFORT_LABEL: Record<Effort, string> = {
  XS: 'XS · 15m', S: 'S · 1h', M: 'M · half-day', L: 'L · full-day+',
};
const EFFORT_TONE: Record<Effort, BadgeTone> = {
  XS: 'emerald', S: 'sky', M: 'amber', L: 'purple',
};
export function EffortPill({ effort }: { effort: Effort }) {
  return <Badge tone={EFFORT_TONE[effort]} title="Effort">{EFFORT_LABEL[effort]}</Badge>;
}

const PRIORITY_TONE: Record<Priority, BadgeTone> = {
  Critical: 'red', High: 'orange', Medium: 'blue', Low: 'slate',
};
export function PriorityBadge({ priority }: { priority: Priority }) {
  return <Badge tone={PRIORITY_TONE[priority]} variant={priority === 'Critical' ? 'primary' : 'secondary'}>{priority}</Badge>;
}

export const DISTRESS_LABEL: Record<DistressLevel, string> = {
  1: 'Mild Annoyance',
  2: 'Daily Friction',
  3: 'Driving Me Crazy',
};
const DISTRESS_TONE: Record<DistressLevel, BadgeTone> = { 1: 'amber', 2: 'orange', 3: 'red' };
export function DistressBadge({ level }: { level: DistressLevel }) {
  return <Badge tone={DISTRESS_TONE[level]}>{DISTRESS_LABEL[level]}</Badge>;
}

const STATUS_TONE: Record<OrderStatus, BadgeTone> = {
  Needed: 'slate',
  Ordered: 'amber',
  Shipped: 'sky',
  Delivered: 'emerald',
  'Needs Return': 'red',
  Returned: 'slate',
};
export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={STATUS_TONE[status]} variant={status === 'Delivered' ? 'primary' : 'secondary'}>{status}</Badge>;
}

export function TagChip({ tag }: { tag: string }) {
  return <span className="text-xs text-slate-500">{tag}</span>;
}

export function BlockerPill({ text, met }: { text: string; met: boolean }) {
  return (
    <Badge tone={met ? 'emerald' : 'amber'}>
      {met ? '✓ ' : '⏳ '}
      {text}
    </Badge>
  );
}

/**
 * Compact requirement on the project board: 📦 for a part that must arrive,
 * 📋 for a step that must be done first (✅ once it is). The full wording stays available to screen readers.
 */
export function RequirePill({
  kind, short, full, met,
}: { kind: 'task' | 'order'; short: string; full: string; met: boolean }) {
  let tone: BadgeTone = 'slate';
  if (met) tone = 'emerald';
  else if (kind === 'order') tone = 'amber';
  return (
    <Badge tone={tone} title={full}>
      <span aria-hidden>{`${kind === 'order' ? '📦' : (met ? '✅' : '📋')} ${short}`}</span>
      <span className="sr-only">{full}</span>
    </Badge>
  );
}
