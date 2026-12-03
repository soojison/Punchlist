import { AssigneeChip } from '../components/people';
import { useMemo } from 'react';
import { Trash2 } from 'lucide-react';
import { usePunchlistStore } from '../store/usePunchlistStore';
import {
  groupOrders, ORDER_GROUP_LABEL, type OrderCardData, type OrderGroupKey,
} from '../store/selectors';
import { addDays, daysBetween, todayISO } from '../lib/date';
import { OrderStatusBadge, StoreBadge, TagChip } from '../components/Badges';
import { btnDanger, btnPrimary, btnSecondary, card, inputCls } from '../components/ui';
import { openOnClick, useDrawerStore } from '../drawer/useDrawerStore';
import { deleteOrderWithConfirm } from '../lib/deleteWithConfirm';

const GROUP_ORDER: OrderGroupKey[] = ['transit', 'delivered', 'needed', 'returns'];

function OrderCard({ data, today }: { data: OrderCardData; today: string }) {
  const {
    order, projects: orderProjects, unlocks, daysSitting,
  } = data;
  const allProjects = usePunchlistStore((s) => s.projects);
  const setStatus = usePunchlistStore((s) => s.setOrderStatus);
  const flag = usePunchlistStore((s) => s.flagForReturn);
  const replace = usePunchlistStore((s) => s.orderReplacement);
  const update = usePunchlistStore((s) => s.updateOrder);
  const allOrders = usePunchlistStore((s) => s.orders);

  const alreadyReplaced = order.status === 'Returned'
    && allOrders.some((o) => o.id !== order.id && o.projectId === order.projectId
      && o.name === order.name && o.status === 'Needed');

  return (
    <li className={`${card} cursor-pointer space-y-2`} {...openOnClick('order', order.id)}>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="text-left font-medium hover:underline" onClick={() => useDrawerStore.getState().open('order', order.id)}>{order.name}</button>
        <StoreBadge store={order.store} storeName={order.storeName} />
        <OrderStatusBadge status={order.status} />
        <span className="text-sm text-stone-500">{orderProjects.map((p) => p.title).join(' · ')}</span>
        <AssigneeChip uid={order.assigneeId} />
        <button type="button" aria-label={`Delete ${order.name}`} onClick={() => deleteOrderWithConfirm(order.id)} className="ml-auto p-1 text-stone-400 hover:text-red-700">
          <Trash2 size={16} aria-hidden />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm text-stone-700">
        {(order.status === 'Ordered' || order.status === 'Shipped' || order.status === 'Needed') && (
          <label className="flex items-center gap-1">
            Expected
            <input
              type="date"
              className={`${inputCls} w-40`}
              value={order.expectedDeliveryDate ?? ''}
              onChange={(e) => update(order.id, { expectedDeliveryDate: e.target.value || null })}
            />
          </label>
        )}
        {order.status === 'Delivered' && daysSitting !== null && unlocks.length > 0 && (
          <span className="font-medium text-amber-800">{`Sitting ${daysSitting} ${daysSitting === 1 ? 'day' : 'days'}`}</span>
        )}
        {order.status === 'Needs Return' && (
          <>
            <label className="flex items-center gap-1">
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
          <a href={order.trackingUrl} target="_blank" rel="noreferrer" className="text-sky-700 underline">Track package</a>
        )}
        {order.tags.map((t) => <TagChip key={t} tag={t} />)}
      </div>

      {unlocks.length > 0 && (
        <p className="text-sm text-stone-600">
          <span className="font-medium">Unlocks tasks: </span>
          {unlocks.map((t) => (orderProjects.length > 1
            ? `${t.title} (${allProjects.find((p) => p.id === t.projectId)?.title ?? '?'})`
            : t.title)).join(' · ')}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {order.status === 'Needed' && <button type="button" className={btnPrimary} onClick={() => setStatus(order.id, 'Ordered')}>Mark Ordered</button>}
        {order.status === 'Ordered' && <button type="button" className={btnSecondary} onClick={() => setStatus(order.id, 'Shipped')}>Mark Shipped</button>}
        {(order.status === 'Ordered' || order.status === 'Shipped') && <button type="button" className={btnPrimary} onClick={() => setStatus(order.id, 'Delivered')}>Mark Delivered</button>}
        {order.status === 'Delivered' && <button type="button" className={btnDanger} onClick={() => flag(order.id)}>Flag for Return</button>}
        {(order.status === 'Needs Return' || (order.status === 'Returned' && !alreadyReplaced)) && (
          <button type="button" className={btnPrimary} onClick={() => replace(order.id)}>Order Replacement</button>
        )}
        {order.status === 'Needs Return' && <button type="button" className={btnSecondary} onClick={() => setStatus(order.id, 'Returned')}>Mark Returned</button>}
      </div>
    </li>
  );
}

export default function OrdersView() {
  const projects = usePunchlistStore((s) => s.projects);
  const distress = usePunchlistStore((s) => s.distress);
  const orders = usePunchlistStore((s) => s.orders);
  const tasks = usePunchlistStore((s) => s.tasks);
  const activeTags = usePunchlistStore((s) => s.activeTags);
  const today = todayISO();

  const groups = useMemo(
    () => groupOrders({
      projects, distress, orders, tasks,
    }, activeTags, today),
    [projects, distress, orders, tasks, activeTags, today],
  );

  const total = GROUP_ORDER.reduce((n, k) => n + groups[k].length, 0);

  return (
    <section aria-labelledby="orders-h" className="space-y-6">
      <h1 id="orders-h" className="text-xl font-semibold">Stuff I ordered</h1>
      {total === 0 && <p className={`${card} text-stone-600`}>No orders yet. Add parts from a project or with Quick add (Cmd/Ctrl+K).</p>}
      {GROUP_ORDER.filter((k) => groups[k].length > 0).map((k) => (
        <div key={k} className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">{`${ORDER_GROUP_LABEL[k]} (${groups[k].length})`}</h2>
          <ul className="space-y-2">
            {groups[k].map((d) => <OrderCard key={d.order.id} data={d} today={today} />)}
          </ul>
        </div>
      ))}
    </section>
  );
}
