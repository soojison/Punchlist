import { useMemo } from 'react';
import {
  Calendar, Check, Lock, Plus, Trash2, Truck, Unlock,
} from 'lucide-react';
import { usePunchlistStore } from '../store/usePunchlistStore';
import {
  groupOrders, orderFilterCounts, orderMatchesFilter, sortOrderCards,
  type OrderCardData, type OrderFilter,
} from '../store/selectors';
import { isReady } from '../domain/engine/blocking';
import { addDays, daysBetween, todayISO } from '../lib/date';
import { completeTaskWithToast, setOrderStatusWithToast } from '../lib/actions';
import { OrderStatusBadge, StoreBadge, TagChip } from '../components/Badges';
import { AssigneeChip } from '../components/people';
import Badge from '../components/Badge';
import OrderStepper from '../components/OrderStepper';
import {
  btnDanger, btnPrimary, btnSecondary, card, inputCls,
} from '../components/ui';
import { openOnClick, useDrawerStore } from '../drawer/useDrawerStore';
import { deleteOrderWithConfirm } from '../lib/deleteWithConfirm';

const FILTERS: { key: OrderFilter; label: string }[] = [
  { key: 'all', label: 'All Items' },
  { key: 'sitting', label: 'Delivered & Sitting Around' },
  { key: 'transit', label: 'On the Way / Needed' },
  { key: 'delivered', label: 'All Delivered' },
  { key: 'returns', label: 'Returns' },
];

function OrderCard({ data, today }: { data: OrderCardData; today: string }) {
  const {
    order, projects: orderProjects, unlocks, daysSitting, inProgressDays,
  } = data;
  const allProjects = usePunchlistStore((s) => s.projects);
  const allTasks = usePunchlistStore((s) => s.tasks);
  const allOrders = usePunchlistStore((s) => s.orders);
  const flag = usePunchlistStore((s) => s.flagForReturn);
  const replace = usePunchlistStore((s) => s.orderReplacement);
  const update = usePunchlistStore((s) => s.updateOrder);
  const isReturn = order.status === 'Needs Return' || order.status === 'Returned';
  const delivered = order.status === 'Delivered';
  const sitting = delivered && daysSitting !== null && unlocks.length > 0;
  const alreadyReplaced = order.status === 'Returned'
    && allOrders.some((o) => o.id !== order.id && o.projectId === order.projectId
      && o.name === order.name && o.status === 'Needed');

  let tone = 'border-slate-200';
  if (sitting) tone = 'border-orange-300 bg-orange-50/40';
  else if (delivered || order.status === 'Returned') tone = 'border-slate-200 bg-slate-50/70';

  return (
    <li className={`${card} flex cursor-pointer flex-col justify-between ${tone}`} {...openOnClick('order', order.id)}>
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <StoreBadge store={order.store} storeName={order.storeName} />
              <OrderStatusBadge status={order.status} />
              {sitting && (
                <Badge tone="orange">
                  {daysSitting === 0 ? 'Sitting since today' : `Sitting ${daysSitting}d unstarted`}
                </Badge>
              )}
              {inProgressDays !== null && (
                <Badge tone="sky">
                  {inProgressDays === 0 ? 'In progress' : `In progress ${inProgressDays}d`}
                </Badge>
              )}
              <AssigneeChip uid={order.assigneeId} />
            </div>
            <h3 className="mt-2 text-base font-bold text-slate-900">
              <button type="button" className="text-left hover:underline" onClick={() => useDrawerStore.getState().open('order', order.id)}>{order.name}</button>
            </h3>
            <p className="mt-0.5 text-xs font-medium text-slate-500">
              {orderProjects.length > 0 ? `For: ${orderProjects.map((p) => p.title).join(' · ')}` : 'No project yet'}
            </p>
            {order.notes?.trim() && <p className="mt-1 line-clamp-2 whitespace-pre-line text-xs text-slate-600" data-testid="order-note">{order.notes}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {!delivered && !isReturn && (
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
                onClick={() => setOrderStatusWithToast(order.id, 'Delivered')}
              >
                <Check size={14} aria-hidden />
                Mark Delivered
              </button>
            )}
            <button type="button" aria-label={`Delete ${order.name}`} onClick={() => deleteOrderWithConfirm(order.id)} className="p-1 text-slate-400 hover:text-red-700">
              <Trash2 size={16} aria-hidden />
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-4 rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs text-slate-600">
          {(order.status === 'Ordered' || order.status === 'Shipped' || order.status === 'Needed') && (
            <label className="flex items-center gap-1.5">
              <Calendar size={14} className="text-indigo-500" aria-hidden />
              ETA:
              <input
                type="date"
                className={`${inputCls} w-40`}
                value={order.expectedDeliveryDate ?? ''}
                onChange={(e) => update(order.id, { expectedDeliveryDate: e.target.value || null })}
              />
            </label>
          )}
          {delivered && (
            <span className="flex items-center gap-1.5">
              <Calendar size={14} className="text-indigo-500" aria-hidden />
              {`Delivered: ${order.deliveredDate ?? ''}`}
            </span>
          )}
          {order.status === 'Needs Return' && (
            <>
              <label className="flex items-center gap-1.5">
                Return by
                <input
                  type="date"
                  className={`${inputCls} w-40`}
                  value={order.returnByDate ?? ''}
                  onChange={(e) => update(order.id, { returnByDate: e.target.value || addDays(today, 30) })}
                />
              </label>
              {order.returnByDate && (
                <span className="font-medium text-red-700">{`${daysBetween(today, order.returnByDate)} days left`}</span>
              )}
            </>
          )}
          {order.trackingUrl && (
            <a href={order.trackingUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sky-700 underline">
              <Truck size={14} aria-hidden />
              Track package
            </a>
          )}
        </div>

        {!isReturn && (
          <div className="mt-3.5"><OrderStepper id={order.id} name={order.name} status={order.status} /></div>
        )}

        <div className="mt-3.5 border-t border-slate-100 pt-3">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {sitting ? 'Delivered & Ready — Start These Next:' : delivered ? 'All Tasks Completed:' : 'Waiting on This Delivery:'}
          </p>
          {unlocks.length === 0 ? (
            <p className="text-xs italic text-slate-400">
              {delivered ? 'Everything using this item is already done!' : 'No active tasks waiting on this item.'}
            </p>
          ) : (
            <ul className="space-y-1.5">
              {unlocks.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2 rounded-md border border-slate-200/70 bg-white/80 px-2.5 py-1.5 text-xs font-medium text-slate-700">
                  <span className="flex min-w-0 items-center gap-1.5">
                    {delivered ? <Unlock size={14} className="shrink-0 text-emerald-500" aria-hidden /> : <Lock size={14} className="shrink-0 text-amber-500" aria-hidden />}
                    <span className="truncate">
                      {orderProjects.length > 1
                        ? `${t.title} (${allProjects.find((p) => p.id === t.projectId)?.title ?? '?'})`
                        : t.title}
                    </span>
                  </span>
                  {delivered && isReady(t, allTasks, allOrders) && (
                    <button
                      type="button"
                      aria-label={`Mark done: ${t.title}`}
                      className="shrink-0 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800"
                      onClick={(e) => { e.stopPropagation(); completeTaskWithToast(t.id); }}
                    >
                      Mark Done ✓
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 pt-2">
        {delivered && <button type="button" className={btnDanger} onClick={() => flag(order.id)}>Flag for Return</button>}
        {(order.status === 'Needs Return' || (order.status === 'Returned' && !alreadyReplaced)) && (
          <button type="button" className={btnPrimary} onClick={() => replace(order.id)}>Order Replacement</button>
        )}
        {order.status === 'Needs Return' && <button type="button" className={btnSecondary} onClick={() => setOrderStatusWithToast(order.id, 'Returned')}>Mark Returned</button>}
        {order.tags.map((t) => <TagChip key={t} tag={t} />)}
      </div>
    </li>
  );
}

interface Props {
  filter?: OrderFilter;
  onFilter?: (filter: OrderFilter) => void;
  onAdd?: () => void;
}

export default function OrdersView({ filter = 'all', onFilter, onAdd }: Props) {
  const projects = usePunchlistStore((s) => s.projects);
  const distress = usePunchlistStore((s) => s.distress);
  const orders = usePunchlistStore((s) => s.orders);
  const tasks = usePunchlistStore((s) => s.tasks);
  const activeTags = usePunchlistStore((s) => s.activeTags);
  const today = todayISO();
  const cards = useMemo(() => {
    const groups = groupOrders({
      projects, distress, orders, tasks,
    }, activeTags, today);
    return [...groups.transit, ...groups.delivered, ...groups.needed, ...groups.returns];
  }, [projects, distress, orders, tasks, activeTags, today]);
  const counts = useMemo(() => orderFilterCounts(cards), [cards]);
  const shown = useMemo(() => sortOrderCards(cards.filter((c) => orderMatchesFilter(c, filter))), [cards, filter]);

  return (
    <section aria-labelledby="orders-h" className="space-y-5">
      <div className={`${card} flex flex-col justify-between gap-4 sm:flex-row sm:items-center`}>
        <div>
          <h1 id="orders-h" className="text-base font-bold text-slate-900">Stuff I Ordered &amp; Incoming Deliveries</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Track orders from Amazon, Lowe&apos;s, IKEA, and more. Marking an order <strong>Delivered</strong> automatically unlocks dependent project tasks.
          </p>
        </div>
        {onAdd && (
          <button type="button" className={`${btnPrimary} inline-flex items-center gap-1.5 self-start sm:self-auto`} onClick={onAdd}>
            <Plus size={14} aria-hidden />
            Add Order / Item
          </button>
        )}
      </div>

      <div role="group" aria-label="Filter orders" className="flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => {
          const active = filter === f.key;
          const hot = f.key === 'sitting' && counts.sitting > 0;
          let tone = 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50';
          if (active) tone = 'border-slate-900 bg-slate-900 text-white';
          else if (hot) tone = 'border-orange-200 bg-orange-50 text-orange-800 hover:bg-orange-100';
          return (
            <button
              key={f.key}
              type="button"
              aria-pressed={active}
              onClick={() => onFilter?.(f.key)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${tone}`}
            >
              {`${f.label} (${counts[f.key]})`}
            </button>
          );
        })}
      </div>

      {cards.length === 0 && <p className={`${card} text-slate-600`}>No orders yet. Add parts from a project or with Quick add (Cmd/Ctrl+K).</p>}
      {cards.length > 0 && shown.length === 0 && <p className={`${card} text-slate-600`}>Nothing matches this filter.</p>}
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {shown.map((d) => <OrderCard key={d.order.id} data={d} today={today} />)}
      </ul>
    </section>
  );
}
