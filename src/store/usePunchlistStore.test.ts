import { emptyData, usePunchlistStore } from './usePunchlistStore';
import { exportJSON, ordersCSV, parseImport, tasksCSV } from '../lib/export';
import { getActionQueue, getAlerts, groupOrders } from './selectors';
import { isReady } from '../domain/engine/blocking';
import { addDays } from '../lib/date';
import { TODAY } from '../test/factories';

const s = () => usePunchlistStore.getState();
const data = () => ({
  projects: s().projects, distress: s().distress, orders: s().orders, tasks: s().tasks,
});

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activeTags: [] });
});

describe('store CRUD + cascades', () => {
  it('adds entities with normalized tags and defaults', () => {
    const pid = s().addProject({ title: ' Entry ', tags: ['Entryway'] });
    const tid = s().addTask({ projectId: pid, title: 'Do it', tags: ['Wood'] })!;
    expect(s().projects[0]).toMatchObject({ title: 'Entry', tags: ['#entryway'], status: 'Active' });
    expect(s().tasks.find((t) => t.id === tid)).toMatchObject({ effort: 'S', priority: 'Medium', tags: ['#wood'] });
  });

  it('refuses tasks/orders for unknown projects', () => {
    expect(s().addTask({ projectId: 'x', title: 'a' })).toBeNull();
    expect(s().addOrder({ projectId: 'x', name: 'a' })).toBeNull();
  });

  it('deleting a task unblocks dependents; deleting an order strips blockers and its return tasks', () => {
    const pid = s().addProject({ title: 'P' });
    const a = s().addTask({ projectId: pid, title: 'A' })!;
    const oid = s().addOrder({ projectId: pid, name: 'O', status: 'Delivered' })!;
    const b = s().addTask({ projectId: pid, title: 'B', blockedByTaskIds: [a], blockedByOrderIds: [oid] })!;
    s().flagForReturn(oid);
    expect(s().tasks.some((t) => t.isReturnTask)).toBe(true);

    s().deleteOrder(oid);
    expect(s().tasks.some((t) => t.isReturnTask)).toBe(false);
    expect(s().tasks.find((t) => t.id === b)!.blockedByOrderIds).toEqual([]);

    s().deleteTask(a);
    expect(s().tasks.find((t) => t.id === b)!.blockedByTaskIds).toEqual([]);
  });

  it('deleting a project removes its tasks/orders and unlinks distress', () => {
    const did = s().addDistress({ title: 'Draft' });
    const pid = s().convertDistress(did)!;
    s().addTask({ projectId: pid, title: 'A' });
    s().addOrder({ projectId: pid, name: 'O' });
    s().deleteProject(pid);
    expect(data()).toMatchObject({ projects: [], tasks: [], orders: [] });
    expect(s().distress[0]).toMatchObject({ linkedProjectId: null, status: 'Logged' });
  });

  it('rejects dependency cycles', () => {
    const pid = s().addProject({ title: 'P' });
    const a = s().addTask({ projectId: pid, title: 'A' })!;
    const b = s().addTask({ projectId: pid, title: 'B', blockedByTaskIds: [a] })!;
    expect(s().updateTask(a, { blockedByTaskIds: [b] })).toBe(false);
    expect(s().updateTask(a, { blockedByTaskIds: [a] })).toBe(false);
    expect(s().tasks.find((t) => t.id === a)!.blockedByTaskIds).toEqual([]);
  });
});

describe('order status automation', () => {
  it('sets deliveredDate on Delivered and clears it when leaving', () => {
    const pid = s().addProject({ title: 'P' });
    const oid = s().addOrder({ projectId: pid, name: 'O', status: 'Shipped' })!;
    s().setOrderStatus(oid, 'Delivered', TODAY);
    expect(s().orders[0]).toMatchObject({ status: 'Delivered', deliveredDate: TODAY });
    s().setOrderStatus(oid, 'Shipped', TODAY);
    expect(s().orders[0].deliveredDate).toBeNull();
  });

  it('Needs Return via setOrderStatus runs the chain reaction', () => {
    const pid = s().addProject({ title: 'P' });
    const oid = s().addOrder({ projectId: pid, name: 'Bench', store: 'IKEA', status: 'Delivered' })!;
    s().setOrderStatus(oid, 'Needs Return', TODAY);
    expect(s().orders[0]).toMatchObject({ status: 'Needs Return', returnByDate: addDays(TODAY, 30) });
    expect(s().tasks[0].title).toBe('Return Bench to IKEA');
  });
});

describe('end-to-end flow', () => {
  it('distress -> project -> orders/tasks -> delivery -> return -> replacement', () => {
    const did = s().addDistress({ title: 'Cluttered entry', distressLevel: 3, tags: ['entryway'] });
    const pid = s().convertDistress(did, {
      description: 'Hooks',
      orders: [{ name: 'Anchors', store: 'Amazon' }, { name: '  ', store: 'Other' }, { name: 'Hooks', store: "Lowe's" }],
      tasks: [
        { title: 'Patch', effort: 'S', priority: 'High' },
        { title: 'Mount', effort: 'S', priority: 'High', waitsOn: ['t:0', 'o:0', 'o:2', 't:5'] },
        { title: '', effort: 'S', priority: 'Low' },
      ],
    })!;
    expect(s().distress[0]).toMatchObject({ linkedProjectId: pid, status: 'In Progress' });
    expect(s().orders.map((o) => o.name)).toEqual(['Anchors', 'Hooks']);
    expect(s().tasks).toHaveLength(2);

    let queue = getActionQueue(data(), [], TODAY);
    expect(queue.map((q) => q.task.title)).toEqual(['Patch']);
    expect(queue[0].unlocks).toBe(1);

    s().toggleTask(queue[0].task.id);
    expect(getActionQueue(data(), [], TODAY)).toHaveLength(0);

    s().orders.forEach((o) => s().setOrderStatus(o.id, 'Delivered', addDays(TODAY, -4)));
    queue = getActionQueue(data(), [], TODAY);
    expect(queue.map((q) => q.task.title)).toEqual(['Mount']);
    expect(getAlerts(data(), [], TODAY).sitting).toHaveLength(2);

    const anchors = s().orders.find((o) => o.name === 'Anchors')!;
    s().flagForReturn(anchors.id, TODAY);
    const mount = s().tasks.find((t) => t.title === 'Mount')!;
    expect(isReady(mount, s().tasks, s().orders)).toBe(false);
    expect(getActionQueue(data(), [], TODAY).map((q) => q.task.title)).toEqual(['Return Anchors to Amazon']);

    const repId = s().orderReplacement(anchors.id)!;
    expect(s().tasks.find((t) => t.id === mount.id)!.blockedByOrderIds).toContain(repId);

    const rt = s().tasks.find((t) => t.isReturnTask)!;
    s().toggleTask(rt.id);
    expect(s().orders.find((o) => o.id === anchors.id)!.status).toBe('Returned');
    expect(groupOrders(data(), [], TODAY).returns).toHaveLength(1);
  });

  it('completing a project resolves its distress; reopening restores In Progress', () => {
    const did = s().addDistress({ title: 'D' });
    const pid = s().convertDistress(did)!;
    s().updateProject(pid, { status: 'Completed' });
    expect(s().distress[0].status).toBe('Resolved');
    s().updateProject(pid, { status: 'Active' });
    expect(s().distress[0].status).toBe('In Progress');
  });

  it('converting twice or an unknown entry is a no-op', () => {
    const did = s().addDistress({ title: 'D' });
    expect(s().convertDistress(did)).not.toBeNull();
    expect(s().convertDistress(did)).toBeNull();
    expect(s().convertDistress('nope')).toBeNull();
    expect(s().projects).toHaveLength(1);
  });

  it('tag filter applies to the queue via project tags', () => {
    const p1 = s().addProject({ title: 'A', tags: ['kitchen'] });
    const p2 = s().addProject({ title: 'B', tags: ['office'] });
    s().addTask({ projectId: p1, title: 'K' });
    s().addTask({ projectId: p2, title: 'O' });
    expect(getActionQueue(data(), ['#kitchen'], TODAY).map((q) => q.task.title)).toEqual(['K']);
    expect(getActionQueue(data(), ['#kitchen', '#office'], TODAY)).toHaveLength(2);
  });

  it('ranks by smart score, descending', () => {
    const p = s().addProject({ title: 'P' });
    s().addTask({ projectId: p, title: 'low', priority: 'Low', effort: 'L' });
    s().addTask({ projectId: p, title: 'crit', priority: 'Critical', effort: 'XS' });
    expect(getActionQueue(data(), [], TODAY).map((q) => q.task.title)).toEqual(['crit', 'low']);
  });
});

describe('sample data + persistence + export', () => {
  it('loads sample data without replacing existing records, and keeps the demo path non-empty', () => {
    s().addProject({ title: 'Mine' });
    s().loadSample(TODAY);
    expect(s().projects.map((p) => p.title)).toContain('Mine');
    expect(s().projects).toHaveLength(2);
    expect(getActionQueue(data(), [], TODAY).length).toBeGreaterThan(0);
    expect(getAlerts(data(), [], TODAY).sitting).toHaveLength(1);
  });

  it('persists data (not filters) to localStorage', () => {
    s().addProject({ title: 'Persist me' });
    s().toggleTagFilter('#x');
    const saved = JSON.parse(localStorage.getItem('punchlist:v1') as string);
    expect(saved.state.projects[0].title).toBe('Persist me');
    expect(saved.state.activeTags).toBeUndefined();
  });

  it('round-trips JSON export/import', () => {
    s().loadSample(TODAY);
    const text = exportJSON(data());
    const parsed = parseImport(text);
    expect(parsed).toEqual(data());
    usePunchlistStore.setState(emptyData());
    s().importData(parsed);
    expect(s().tasks).toHaveLength(4);
  });

  it('rejects malformed imports', () => {
    expect(() => parseImport('nope')).toThrow('valid JSON');
    expect(() => parseImport('{"projects":[]}')).toThrow('distress');
    expect(() => parseImport('{"projects":[{}],"distress":[],"orders":[],"tasks":[]}')).toThrow('id');
  });

  it('exports CSV with quoting', () => {
    const pid = s().addProject({ title: 'P, "quoted"' });
    s().addOrder({ projectId: pid, name: 'A,B', store: 'IKEA' });
    s().addTask({ projectId: pid, title: 'T', tags: ['a', 'b'] });
    expect(ordersCSV(data()).split('\n')[1]).toMatch(/^"P, ""quoted""","A,B",IKEA,Needed/);
    expect(tasksCSV(data()).split('\n')[1]).toBe('"P, ""quoted""",T,S,Medium,false,false,#a #b');
  });
});
