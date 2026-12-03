import type {
  DistressLevel, Effort, OrderStatus, Priority, Store,
} from '../domain/types';
import { storeLabel } from '../domain/orders';

const base = 'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap';

const STORE_STYLE: Record<Store, string> = {
  Amazon: 'bg-amber-100 text-amber-900',
  "Lowe's": 'bg-blue-100 text-blue-900',
  'Home Depot': 'bg-orange-100 text-orange-900',
  IKEA: 'bg-yellow-100 text-sky-900',
  Target: 'bg-red-100 text-red-900',
  'Local Hardware': 'bg-green-100 text-green-900',
  Other: 'bg-stone-200 text-stone-800',
};

export function StoreBadge({ store, storeName }: { store: Store; storeName?: string }) {
  return <span className={`${base} ${STORE_STYLE[store]}`}>{storeLabel({ store, storeName })}</span>;
}

const EFFORT_LABEL: Record<Effort, string> = {
  XS: 'XS · 15m', S: 'S · 1h', M: 'M · half-day', L: 'L · full-day+',
};

export function EffortPill({ effort }: { effort: Effort }) {
  return (
    <span className={`${base} bg-stone-100 text-stone-700 ring-1 ring-stone-300`} title="Effort">
      {EFFORT_LABEL[effort]}
    </span>
  );
}

const PRIORITY_STYLE: Record<Priority, string> = {
  Critical: 'bg-red-600 text-white',
  High: 'bg-orange-500 text-white',
  Medium: 'bg-sky-100 text-sky-900',
  Low: 'bg-stone-100 text-stone-700',
};

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <span className={`${base} ${PRIORITY_STYLE[priority]}`}>{priority}</span>;
}

export const DISTRESS_LABEL: Record<DistressLevel, string> = {
  1: 'Mild Annoyance',
  2: 'Daily Friction',
  3: 'Driving Me Crazy',
};

const DISTRESS_STYLE: Record<DistressLevel, string> = {
  1: 'bg-yellow-100 text-yellow-900',
  2: 'bg-orange-100 text-orange-900',
  3: 'bg-red-100 text-red-900',
};

export function DistressBadge({ level }: { level: DistressLevel }) {
  return <span className={`${base} ${DISTRESS_STYLE[level]}`}>{DISTRESS_LABEL[level]}</span>;
}

const STATUS_STYLE: Record<OrderStatus, string> = {
  Needed: 'bg-stone-200 text-stone-800',
  Ordered: 'bg-sky-100 text-sky-900',
  Shipped: 'bg-indigo-100 text-indigo-900',
  Delivered: 'bg-green-100 text-green-900',
  'Needs Return': 'bg-red-100 text-red-900',
  Returned: 'bg-stone-100 text-stone-600',
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`${base} ${STATUS_STYLE[status]}`}>{status}</span>;
}

export function TagChip({ tag }: { tag: string }) {
  return <span className="text-xs text-stone-500">{tag}</span>;
}

export function BlockerPill({ text, met }: { text: string; met: boolean }) {
  return (
    <span
      className={`${base} ${met ? 'bg-green-50 text-green-800 ring-1 ring-green-200' : 'bg-amber-50 text-amber-900 ring-1 ring-amber-300'}`}
    >
      {met ? '✓ ' : '⏳ '}
      {text}
    </span>
  );
}
