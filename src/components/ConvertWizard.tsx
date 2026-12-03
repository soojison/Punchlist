import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import Modal from './Modal';
import {
  EFFORTS, Field, PRIORITIES, STORES,
} from './forms';
import { btnPrimary, btnSecondary, inputCls } from './ui';
import { usePunchlistStore, type ConvertSetup } from '../store/usePunchlistStore';
import type { DistressEntry, Effort, Priority, Store } from '../domain/types';

interface OrderRow { name: string; store: Store; storeName?: string }
interface TaskRow { title: string; effort: Effort; priority: Priority; waitsOn: string[] }

interface Props {
  entry: DistressEntry;
  onClose: () => void;
  onDone?: (projectId: string) => void;
}

/** Guided setup: project details, initial orders, then tasks (with "waits on" links). */
export default function ConvertWizard({ entry, onClose, onDone }: Props) {
  const convert = usePunchlistStore((s) => s.convertDistress);
  const [title, setTitle] = useState(entry.title);
  const [description, setDescription] = useState(entry.notes);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([{
    title: '', effort: 'S', priority: 'Medium', waitsOn: [],
  }]);

  const patchOrder = (i: number, p: Partial<OrderRow>) => setOrders((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...p } : r)));
  const patchTask = (i: number, p: Partial<TaskRow>) => setTasks((rows) => rows.map((r, idx) => (idx === i ? { ...r, ...p } : r)));
  const toggleWait = (i: number, ref: string) => patchTask(i, {
    waitsOn: tasks[i].waitsOn.includes(ref) ? tasks[i].waitsOn.filter((x) => x !== ref) : [...tasks[i].waitsOn, ref],
  });
  // Removing a row shifts indexes, so drop links that pointed at or past it.
  const removeOrder = (i: number) => {
    setOrders((rows) => rows.filter((_, idx) => idx !== i));
    setTasks((rows) => rows.map((t) => ({
      ...t,
      waitsOn: t.waitsOn.flatMap((ref) => {
        const [kind, n] = ref.split(':');
        if (kind !== 'o') return [ref];
        if (Number(n) === i) return [];
        return [Number(n) > i ? `o:${Number(n) - 1}` : ref];
      }),
    })));
  };
  const removeTask = (i: number) => {
    setTasks((rows) => rows.filter((_, idx) => idx !== i).map((t) => ({
      ...t,
      waitsOn: t.waitsOn.flatMap((ref) => {
        const [kind, n] = ref.split(':');
        if (kind !== 't') return [ref];
        if (Number(n) === i) return [];
        return [Number(n) > i ? `t:${Number(n) - 1}` : ref];
      }),
    })));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const setup: ConvertSetup = {
      title, description, orders, tasks,
    };
    const id = convert(entry.id, setup);
    if (id) onDone?.(id);
    onClose();
  };

  return (
    <Modal title="Turn into Project Plan" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Project title">
          <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Description">
          <textarea className={inputCls} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>

        <section aria-label="Initial orders" className="space-y-2">
          <h3 className="text-sm font-semibold">Parts &amp; orders</h3>
          {orders.map((o, i) => (
            // eslint-disable-next-line react/no-array-index-key
            <div key={i} className="flex gap-2">
              <input aria-label={`Order ${i + 1} name`} className={inputCls} value={o.name} onChange={(e) => patchOrder(i, { name: e.target.value })} placeholder="Item name" />
              <select aria-label={`Order ${i + 1} store`} className={`${inputCls} max-w-[9rem]`} value={o.store} onChange={(e) => patchOrder(i, { store: e.target.value as Store })}>
                {STORES.map((s) => <option key={s}>{s}</option>)}
              </select>
              {o.store === 'Other' && (
                <input aria-label={`Order ${i + 1} store name`} className={`${inputCls} max-w-[9rem]`} value={o.storeName ?? ''} onChange={(e) => patchOrder(i, { storeName: e.target.value })} placeholder="Store name" />
              )}
              <button type="button" aria-label={`Remove order ${i + 1}`} onClick={() => removeOrder(i)} className="p-1 text-slate-500 hover:text-red-700"><Trash2 size={16} aria-hidden /></button>
            </div>
          ))}
          <button type="button" className={btnSecondary} onClick={() => setOrders((r) => [...r, { name: '', store: 'Amazon' }])}>
            <Plus size={14} className="mr-1 inline" aria-hidden />
            Add order
          </button>
        </section>

        <section aria-label="Initial tasks" className="space-y-3">
          <h3 className="text-sm font-semibold">Step-by-step tasks</h3>
          {tasks.map((t, i) => (
            // eslint-disable-next-line react/no-array-index-key
            <div key={i} className="space-y-1 rounded-md border border-slate-200 p-2">
              <div className="flex gap-2">
                <input aria-label={`Task ${i + 1} title`} className={inputCls} value={t.title} onChange={(e) => patchTask(i, { title: e.target.value })} placeholder={`Step ${i + 1}`} />
                <select aria-label={`Task ${i + 1} effort`} className={`${inputCls} max-w-[4.5rem]`} value={t.effort} onChange={(e) => patchTask(i, { effort: e.target.value as Effort })}>
                  {EFFORTS.map((x) => <option key={x}>{x}</option>)}
                </select>
                <select aria-label={`Task ${i + 1} priority`} className={`${inputCls} max-w-[6.5rem]`} value={t.priority} onChange={(e) => patchTask(i, { priority: e.target.value as Priority })}>
                  {PRIORITIES.map((x) => <option key={x}>{x}</option>)}
                </select>
                <button type="button" aria-label={`Remove task ${i + 1}`} onClick={() => removeTask(i)} className="p-1 text-slate-500 hover:text-red-700"><Trash2 size={16} aria-hidden /></button>
              </div>
              {(i > 0 || orders.length > 0) && (
                <div className="flex flex-wrap gap-x-3 text-xs text-slate-700">
                  <span className="font-medium">Waits on:</span>
                  {orders.map((o, oi) => (
                    // eslint-disable-next-line react/no-array-index-key
                    <label key={`o${oi}`} className="flex items-center gap-1">
                      <input type="checkbox" checked={t.waitsOn.includes(`o:${oi}`)} onChange={() => toggleWait(i, `o:${oi}`)} />
                      {o.name.trim() || `Order ${oi + 1}`}
                    </label>
                  ))}
                  {tasks.slice(0, i).map((p, pi) => (
                    // eslint-disable-next-line react/no-array-index-key
                    <label key={`t${pi}`} className="flex items-center gap-1">
                      <input type="checkbox" checked={t.waitsOn.includes(`t:${pi}`)} onChange={() => toggleWait(i, `t:${pi}`)} />
                      {p.title.trim() || `Step ${pi + 1}`}
                    </label>
                  ))}
                </div>
              )}
            </div>
          ))}
          <button type="button" className={btnSecondary} onClick={() => setTasks((r) => [...r, { title: '', effort: 'S', priority: 'Medium', waitsOn: [] }])}>
            <Plus size={14} className="mr-1 inline" aria-hidden />
            Add task
          </button>
        </section>

        <div className="flex justify-end gap-2">
          <button type="button" className={btnSecondary} onClick={onClose}>Cancel</button>
          <button type="submit" className={btnPrimary}>Create project</button>
        </div>
      </form>
    </Modal>
  );
}
