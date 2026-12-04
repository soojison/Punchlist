import { useToast } from './toast';
import { useMemo, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { usePunchlistStore } from '../store/usePunchlistStore';
import { parseTagInput } from '../lib/tags';
import type {
  DistressLevel, Effort, OrderStatus, Priority, Store,
} from '../domain/types';
import { DISTRESS_LABEL } from './Badges';
import { orderInProject, orderProjectIds } from '../domain/orders';
import Combobox from './Combobox';
import { btnPrimary, inputCls } from './ui';

export const STORES: Store[] = ['Amazon', "Lowe's", 'Home Depot', 'IKEA', 'Target', 'Wayfair', 'Local Hardware', 'Other'];
export const EFFORTS: Effort[] = ['XS', 'S', 'M', 'L'];
export const PRIORITIES: Priority[] = ['Low', 'Medium', 'High', 'Critical'];

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
    </label>
  );
}

export function DistressCaptureForm({ onDone }: { onDone?: () => void }) {
  const addDistress = usePunchlistStore((s) => s.addDistress);
  const [title, setTitle] = useState('');
  const [level, setLevel] = useState<DistressLevel>(2);
  const [tags, setTags] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addDistress({ title, distressLevel: level, tags: parseTagInput(tags) });
    useToast.getState().show('Friction logged', 'Ready to convert into an action plan whenever you are.');
    setTitle('');
    setTags('');
    onDone?.();
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="What is bothering you in your home?">
        <input className={`${inputCls} py-2.5 text-base`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Cold draft from the living room window" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Distress level">
          <select className={`${inputCls} py-2.5 text-base`} value={level} onChange={(e) => setLevel(Number(e.target.value) as DistressLevel)}>
            {([1, 2, 3] as DistressLevel[]).map((l) => <option key={l} value={l}>{`${l}: ${DISTRESS_LABEL[l]}`}</option>)}
          </select>
        </Field>
        <Field label="Tags">
          <input className={`${inputCls} py-2.5 text-base`} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="living-room, plumbing" />
        </Field>
      </div>
      <div className="flex justify-end">
        <button type="submit" className={`${btnPrimary} px-5 py-2`} disabled={!title.trim()}>Save Friction Log</button>
      </div>
    </form>
  );
}

interface ProjectSelectProps {
  value: string;
  onChange: (id: string) => void;
}

function ProjectSelect({ value, onChange }: ProjectSelectProps) {
  const projects = usePunchlistStore((s) => s.projects);
  return (
    <div className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">Project</span>
      <Combobox
        label="Project"
        value={value}
        options={[{ value: '', label: 'No project (add to one later)' }, ...projects.map((p) => ({ value: p.id, label: p.title }))]}
        onSelect={onChange}
      />
    </div>
  );
}

interface TaskFormProps {
  /** A project id or null (unassigned) fixes the target; omit to let the user choose. */
  projectId?: string | null;
  onDone?: () => void;
}

export function AddTaskForm({ projectId: fixedProject, onDone }: TaskFormProps) {
  const projects = usePunchlistStore((s) => s.projects);
  const allTasks = usePunchlistStore((s) => s.tasks);
  const allOrders = usePunchlistStore((s) => s.orders);
  const addTask = usePunchlistStore((s) => s.addTask);
  const addOrderToProject = usePunchlistStore((s) => s.addOrderToProject);

  const [chosen, setChosen] = useState('');
  const projectId = fixedProject !== undefined ? fixedProject : (chosen || null);
  const [title, setTitle] = useState('');
  const [effort, setEffort] = useState<Effort>('S');
  const [priority, setPriority] = useState<Priority>('Medium');
  const [tags, setTags] = useState('');
  const [taskDeps, setTaskDeps] = useState<string[]>([]);
  const [orderDeps, setOrderDeps] = useState<string[]>([]);

  const tasks = useMemo(() => allTasks.filter((t) => t.projectId === projectId && !t.completed), [allTasks, projectId]);

  const blockerOptions = useMemo(() => [
    ...tasks.filter((t) => !taskDeps.includes(t.id)).map((t) => ({ value: `t:${t.id}`, label: `Task: ${t.title}`, group: 'Tasks' })),
    ...allOrders
      .filter((o) => !orderDeps.includes(o.id))
      .sort((a, b) => Number(orderInProject(b, projectId)) - Number(orderInProject(a, projectId)))
      .map((o) => {
        if (orderInProject(o, projectId)) return { value: `o:${o.id}`, label: `Order: ${o.name}`, group: 'Orders' };
        const where = orderProjectIds(o).map((pid) => projects.find((p) => p.id === pid)?.title).filter(Boolean).join(', ');
        return { value: `o:${o.id}`, label: `Order: ${o.name} (${where ? `from ${where}` : 'no project'})`, group: 'Orders' };
      }),
  ], [tasks, allOrders, taskDeps, orderDeps, projectId, projects]);
  const chosenBlockers = [
    ...taskDeps.map((tid) => ({ value: `t:${tid}`, label: `Task: ${allTasks.find((t) => t.id === tid)?.title ?? '?'}` })),
    ...orderDeps.map((oid) => ({ value: `o:${oid}`, label: `Order: ${allOrders.find((o) => o.id === oid)?.name ?? '?'}` })),
  ];
  const addBlocker = (value: string) => {
    if (value.startsWith('t:')) setTaskDeps((d) => [...d, value.slice(2)]);
    else setOrderDeps((d) => [...d, value.slice(2)]);
  };
  const removeBlocker = (value: string) => {
    if (value.startsWith('t:')) setTaskDeps((d) => d.filter((x) => x !== value.slice(2)));
    else setOrderDeps((d) => d.filter((x) => x !== value.slice(2)));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (projectId !== null) {
      orderDeps.forEach((oid) => {
        const order = allOrders.find((o) => o.id === oid);
        if (order && !orderInProject(order, projectId)) addOrderToProject(oid, projectId);
      });
    }
    addTask({
      projectId,
      title,
      effort,
      priority,
      tags: parseTagInput(tags),
      blockedByTaskIds: taskDeps,
      blockedByOrderIds: orderDeps,
    });
    useToast.getState().show('Task added', title.trim());
    setTitle('');
    setTags('');
    setTaskDeps([]);
    setOrderDeps([]);
    onDone?.();
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      {fixedProject === undefined && <ProjectSelect value={chosen} onChange={(id) => { setChosen(id); setTaskDeps([]); setOrderDeps([]); }} />}
      <Field label="Task">
        <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Mount entryway hooks" />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Effort">
          <select className={inputCls} value={effort} onChange={(e) => setEffort(e.target.value as Effort)}>
            {EFFORTS.map((x) => <option key={x}>{x}</option>)}
          </select>
        </Field>
        <Field label="Priority">
          <select className={inputCls} value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
            {PRIORITIES.map((x) => <option key={x}>{x}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Tags">
        <input className={inputCls} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="electrical, entryway" />
      </Field>
      {blockerOptions.length + taskDeps.length + orderDeps.length > 0 && (
        <div className="space-y-2 text-sm">
          <span className="block font-medium text-slate-700">Blocked by</span>
          <div className="flex flex-wrap gap-1">
            {chosenBlockers.map((b) => (
              <span key={b.value} className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
                {b.label}
                <button type="button" aria-label={`Remove blocker ${b.label}`} onClick={() => removeBlocker(b.value)}>
                  <X size={12} aria-hidden />
                </button>
              </span>
            ))}
          </div>
          {blockerOptions.length > 0 && (
            <Combobox
              label="Add blocker"
              placeholder="+ Add blocker (type to search)"
              options={blockerOptions}
              onSelect={addBlocker}
            />
          )}
        </div>
      )}
      <button type="submit" className={btnPrimary} disabled={!title.trim()}>Add task</button>
    </form>
  );
}

export function AddOrderForm({ projectId: fixedProject, onDone }: TaskFormProps) {
  const projects = usePunchlistStore((s) => s.projects);
  const addOrder = usePunchlistStore((s) => s.addOrder);
  const [chosen, setChosen] = useState('');
  const projectId = fixedProject !== undefined ? fixedProject : (chosen || null);
  const [name, setName] = useState('');
  const [store, setStore] = useState<Store>('Amazon');
  const [storeName, setStoreName] = useState('');
  const [status, setStatus] = useState<OrderStatus>('Needed');
  const [expected, setExpected] = useState('');
  const [tags, setTags] = useState('');
  const [notes, setNotes] = useState('');
  const [shared, setShared] = useState<string[]>([]);
  const otherProjects = projects.filter((p) => p.id !== projectId);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    addOrder({
      projectId,
      name,
      store,
      storeName,
      alsoUsedIn: shared,
      status,
      expectedDeliveryDate: expected || null,
      notes,
      tags: parseTagInput(tags),
    });
    useToast.getState().show('Order added', name.trim());
    setName('');
    setStoreName('');
    setShared([]);
    setExpected('');
    setTags('');
    setNotes('');
    onDone?.();
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      {fixedProject === undefined && <ProjectSelect value={chosen} onChange={(id) => { setChosen(id); setShared([]); }} />}
      <Field label="Item">
        <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Lutron Caseta Smart Dimmer Switch" />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Store">
          <select className={inputCls} value={store} onChange={(e) => setStore(e.target.value as Store)}>
            {STORES.map((x) => <option key={x}>{x}</option>)}
          </select>
        </Field>
        <Field label="Status">
          <select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value as OrderStatus)}>
            {(['Needed', 'Ordered', 'Shipped', 'Delivered'] as OrderStatus[]).map((x) => <option key={x}>{x}</option>)}
          </select>
        </Field>
      </div>
      {store === 'Other' && (
        <Field label="Store name">
          <input className={inputCls} value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="Type the store, e.g. Costco" />
        </Field>
      )}
      <Field label="Expected delivery">
        <input type="date" className={inputCls} value={expected} onChange={(e) => setExpected(e.target.value)} />
      </Field>
      {projectId !== null && otherProjects.length > 0 && (
        <fieldset className="rounded-md border border-slate-200 p-2 text-sm">
          <legend className="px-1 font-medium text-slate-700">Also used in</legend>
          {otherProjects.map((p) => (
            <label key={p.id} className="flex items-center gap-2 py-0.5">
              <input
                type="checkbox"
                checked={shared.includes(p.id)}
                onChange={() => setShared((l) => (l.includes(p.id) ? l.filter((x) => x !== p.id) : [...l, p.id]))}
              />
              {p.title}
            </label>
          ))}
        </fieldset>
      )}
      <Field label="Notes (optional)">
        <textarea className={inputCls} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Size, quantity, things to watch out for…" />
      </Field>
      <Field label="Tags">
        <input className={inputCls} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="electrical" />
      </Field>
      <button type="submit" className={btnPrimary} disabled={!name.trim()}>Add order</button>
    </form>
  );
}
