import { useEffect, useMemo, useState } from 'react';
import { Copy, ExternalLink, X } from 'lucide-react';
import { orderProjectIds } from '../domain/orders';
import { usePunchlistStore } from '../store/usePunchlistStore';
import { tasksWaitingOnOrder } from '../domain/engine/unlocks';
import type { OrderStatus, Store } from '../domain/types';
import { daysBetween, todayISO } from '../lib/date';
import { safeUrl } from '../lib/links';
import { STORES } from '../components/forms';
import { inputCls, btnSecondary } from '../components/ui';
import Combobox from '../components/Combobox';
import { ActivityList, AssigneePicker, Attribution } from '../components/people';
import DetailHeader, { DetailFooter, type HeaderAction } from './DetailHeader';
import {
  NotesEditor, Prop, Section, TagEditor, TextField, saved,
} from './fields';
import { useDrawerStore } from './useDrawerStore';
import { deleteOrderWithConfirm } from '../lib/deleteWithConfirm';

const STATUSES: OrderStatus[] = ['Needed', 'Ordered', 'Shipped', 'Delivered', 'Needs Return', 'Returned'];

export default function OrderDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const order = usePunchlistStore((s) => s.orders.find((o) => o.id === id));
  const tasks = usePunchlistStore((s) => s.tasks);
  const project = usePunchlistStore((s) => s.projects.find((p) => p.id === order?.projectId));
  const projects = usePunchlistStore((s) => s.projects);
  const updateTask = usePunchlistStore((s) => s.updateTask);
  const addOrderToProject = usePunchlistStore((s) => s.addOrderToProject);
  const updateOrder = usePunchlistStore((s) => s.updateOrder);
  const setOrderStatus = usePunchlistStore((s) => s.setOrderStatus);
  const flagForReturn = usePunchlistStore((s) => s.flagForReturn);
  const orderReplacement = usePunchlistStore((s) => s.orderReplacement);
  const open = useDrawerStore((s) => s.open);
  const [copied, setCopied] = useState(false);

  useEffect(() => { if (!order) onClose(); }, [order, onClose]);
  const unlocks = useMemo(() => tasksWaitingOnOrder(id, tasks), [id, tasks]);

  if (!order) return null;

  const patch = saved((p: Parameters<typeof updateOrder>[1]) => { updateOrder(id, p); });
  const markSaved = () => useDrawerStore.getState().markSaved();
  const memberIds = orderProjectIds(order);
  const addableProjects = projects.filter((p) => !memberIds.includes(p.id));
  const waitableTasks = tasks.filter((t) => !t.completed && !t.blockedByOrderIds.includes(id));

  const unlinkTask = saved((taskId: string) => {
    const t = tasks.find((x) => x.id === taskId);
    if (t) updateTask(taskId, { blockedByOrderIds: t.blockedByOrderIds.filter((x) => x !== id) });
  });
  // A task from a project the order is not in yet pulls the order into that project.
  const linkTask = saved((taskId: string) => {
    const t = tasks.find((x) => x.id === taskId);
    if (!t) return;
    if (t.projectId !== null && !memberIds.includes(t.projectId)) addOrderToProject(id, t.projectId);
    updateTask(taskId, { blockedByOrderIds: [...t.blockedByOrderIds, id] });
  });
  const removeFromProject = (pid: string) => {
    const waiting = tasks.filter((t) => t.projectId === pid && t.blockedByOrderIds.includes(id));
    const title = projects.find((p) => p.id === pid)?.title ?? 'that project';
    // eslint-disable-next-line no-alert
    if (waiting.length > 0 && !window.confirm(`${waiting.length} ${waiting.length === 1 ? 'task' : 'tasks'} in "${title}" will stop waiting on this order.`)) return;
    waiting.forEach((t) => updateTask(t.id, { blockedByOrderIds: t.blockedByOrderIds.filter((x) => x !== id) }));
    const rest = memberIds.filter((x) => x !== pid);
    patch({ projectId: rest[0] ?? null, alsoUsedIn: rest.slice(1) });
  };
  const link = safeUrl(order.trackingUrl);

  const actions: HeaderAction[] = [];
  if (order.status === 'Needed') actions.push({ label: 'Mark Ordered', onClick: () => { setOrderStatus(id, 'Ordered'); markSaved(); } });
  if (order.status === 'Ordered' || order.status === 'Shipped') actions.push({ label: 'Mark Delivered', onClick: () => { setOrderStatus(id, 'Delivered'); markSaved(); } });
  if (order.status === 'Delivered') actions.push({ label: 'Flag for Return', tone: 'danger', onClick: () => { flagForReturn(id); markSaved(); } });
  if (order.status === 'Needs Return') actions.push({ label: 'Order Replacement', onClick: () => { orderReplacement(id); markSaved(); } });

  actions.push({ label: 'Delete', tone: 'danger', onClick: () => { deleteOrderWithConfirm(id); } });

  const copyOrderNumber = async () => {
    try {
      await navigator.clipboard.writeText(order.orderNumber ?? '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  const showExpected = order.status === 'Needed' || order.status === 'Ordered' || order.status === 'Shipped';

  return (
    <>
      <DetailHeader
        fallback="No project"
        crumb={project ? { label: project.title, onClick: () => open('project', project.id) } : undefined}
        onClose={onClose}
      />
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <TextField
          label="Title"
          value={order.name}
          onSave={(v) => { if (v.trim()) updateOrder(id, { name: v.trim() }); }}
          className="w-full rounded border border-transparent px-1 py-1 text-lg font-semibold hover:border-slate-300 focus:border-indigo-600 focus:outline-none"
        />

        <Attribution createdBy={order.createdBy} createdAt={order.createdAt} />
        <AssigneePicker value={order.assigneeId} onChange={(assigneeId) => patch({ assigneeId })} />
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
          <Prop label="Store">
            <select className={inputCls} value={order.store} onChange={(e) => patch({ store: e.target.value as Store })}>
              {STORES.map((x) => <option key={x}>{x}</option>)}
            </select>
          </Prop>
          <Prop label="Status">
            <select className={inputCls} value={order.status} onChange={(e) => { setOrderStatus(id, e.target.value as OrderStatus); markSaved(); }}>
              {STATUSES.map((x) => <option key={x}>{x}</option>)}
            </select>
          </Prop>
          {showExpected && (
            <Prop label="Expected delivery">
              <input type="date" className={inputCls} value={order.expectedDeliveryDate ?? ''} onChange={(e) => patch({ expectedDeliveryDate: e.target.value || null })} />
            </Prop>
          )}
          {order.status === 'Needs Return' && (
            <Prop label="Return by">
              <input type="date" className={inputCls} value={order.returnByDate ?? ''} onChange={(e) => patch({ returnByDate: e.target.value || null })} />
              {order.returnByDate && <span className="text-xs text-red-700">{`${daysBetween(todayISO(), order.returnByDate)} days left`}</span>}
            </Prop>
          )}
          {order.status === 'Delivered' && order.deliveredDate && (
            <Prop label="Delivered">
              <input type="date" className={inputCls} value={order.deliveredDate} onChange={(e) => patch({ deliveredDate: e.target.value || null })} />
            </Prop>
          )}
        </div>

        {order.store === 'Other' && (
          <Prop label="Store name">
            <TextField label="Store name" value={order.storeName ?? ''} onSave={(v) => updateOrder(id, { storeName: v.trim() })} placeholder="Type the store, e.g. Costco" />
          </Prop>
        )}

        <Prop label="Order number">
          <div className="flex gap-2">
            <TextField label="Order number" value={order.orderNumber ?? ''} onSave={(v) => updateOrder(id, { orderNumber: v.trim() })} placeholder="e.g. 113-4455667-8899" />
            <button type="button" className={btnSecondary} onClick={copyOrderNumber} disabled={!order.orderNumber} aria-label="Copy order number">
              <Copy size={14} aria-hidden />
              <span className="ml-1">{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </Prop>

        <Prop label="Tracking link">
          <div className="flex gap-2">
            <TextField label="Tracking link" value={order.trackingUrl ?? ''} onSave={(v) => updateOrder(id, { trackingUrl: v.trim() })} placeholder="https://…" />
            {link && (
              <a href={link} target="_blank" rel="noreferrer noopener" className={`${btnSecondary} inline-flex items-center`} aria-label="Open tracking link">
                <ExternalLink size={14} aria-hidden />
              </a>
            )}
          </div>
          {order.trackingUrl && !link && <span className="text-xs text-red-700">Not a valid http(s) link.</span>}
        </Prop>

        {order.status === 'Needs Return' && (
          <Prop label="Return instructions">
            <TextField
              label="Return instructions"
              multiline
              value={order.returnInstructions ?? ''}
              onSave={(v) => updateOrder(id, { returnInstructions: v })}
              placeholder="Drop off QR code at the store by Jan 15"
            />
          </Prop>
        )}

        <Prop label="Tags">
          <TagEditor tags={order.tags} onChange={(tags) => patch({ tags })} />
        </Prop>

        <Section title="Projects">
          {memberIds.length === 0 && <p className="text-sm text-slate-500">Not in a project yet.</p>}
          <ul className="space-y-1">
            {memberIds.map((pid) => {
              const p = projects.find((x) => x.id === pid);
              if (!p) return null;
              return (
                <li key={pid} className="flex items-center gap-2 text-sm">
                  <button type="button" className="text-sky-700 underline" onClick={() => open('project', pid)}>{p.title}</button>
                  {pid === order.projectId && memberIds.length > 1 && <span className="text-xs text-slate-500">ordered for</span>}
                  <button type="button" aria-label={`Remove from ${p.title}`} onClick={() => removeFromProject(pid)} className="p-1 text-slate-400 hover:text-red-700">
                    <X size={14} aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
          {addableProjects.length > 0 && (
            <Combobox
              label={memberIds.length === 0 ? 'Add to a project' : 'Use in another project'}
              placeholder={memberIds.length === 0 ? '+ Add to a project' : '+ Use in another project'}
              options={addableProjects.map((p) => ({ value: p.id, label: p.title }))}
              onSelect={(pid) => { addOrderToProject(id, pid); markSaved(); }}
            />
          )}
        </Section>

        <Section title="Unlocks">
          {unlocks.length === 0 && <p className="text-sm text-slate-500">No tasks are waiting on this item.</p>}
          <ul className="space-y-1">
            {unlocks.map((t) => (
              <li key={t.id} className="flex items-center gap-2">
                <button type="button" className="text-sm text-sky-700 underline" onClick={() => open('task', t.id)}>{t.title}</button>
                {memberIds.length > 1 && <span className="text-xs text-slate-500">{projects.find((p) => p.id === t.projectId)?.title}</span>}
                <button type="button" aria-label={`Stop ${t.title} waiting on this`} onClick={() => unlinkTask(t.id)} className="p-1 text-slate-400 hover:text-red-700">
                  <X size={14} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          {waitableTasks.length > 0 && (
            <Combobox
              label="Add task that needs this"
              placeholder="+ Add task that needs this (type to search)"
              options={waitableTasks.map((t) => ({
                value: t.id,
                label: `${t.title} (${projects.find((p) => p.id === t.projectId)?.title ?? 'No project'})`,
              }))}
              onSelect={linkTask}
            />
          )}
        </Section>

        <Section title="Notes">
          <NotesEditor value={order.notes ?? ''} onSave={(v) => updateOrder(id, { notes: v })} />
        </Section>
        <Section title="Activity">
          <ActivityList entityId={id} />
        </Section>
      </div>
      <DetailFooter actions={actions} />
    </>
  );
}
