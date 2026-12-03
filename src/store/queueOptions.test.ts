import {
  getActionQueue, getCounts, getSittingBoxes, groupOrders, orderFilterCounts, orderMatchesFilter, sortOrderCards,
} from './selectors';
import { emptyData } from './usePunchlistStore';
import {
  makeDistress, makeOrder, makeProject, makeTask, TODAY,
} from '../test/factories';

const data = (over: Partial<ReturnType<typeof emptyData>> = {}) => ({ ...emptyData(), projects: [makeProject()], ...over });
const ids = (q: { task: { id: string } }[]) => q.map((i) => i.task.id);

describe('getActionQueue options', () => {
  const tasks = [
    makeTask({ id: 'big', effort: 'L', priority: 'Critical' }),
    makeTask({ id: 'quick', effort: 'XS', priority: 'Low' }),
    makeTask({ id: 'gate', effort: 'M', priority: 'Low' }),
    makeTask({ id: 'after', blockedByTaskIds: ['gate'], priority: 'Critical' }),
  ];

  it('hides blocked tasks by default', () => {
    expect(ids(getActionQueue(data({ tasks }), [], TODAY))).not.toContain('after');
  });

  it('lists blocked tasks last with their unmet blockers when asked', () => {
    const q = getActionQueue(data({ tasks }), [], TODAY, { showBlocked: true, sortBy: 'smart' });
    const last = q[q.length - 1];
    expect(last.task.id).toBe('after');
    expect(last).toMatchObject({ blocked: true });
    expect(last.blockers.map((b) => b.met)).toEqual([false]);
    expect(q.slice(0, -1).every((i) => !i.blocked && i.blockers.length === 0)).toBe(true);
  });

  it('never lists completed tasks', () => {
    const done = makeTask({ id: 'done', completed: true });
    expect(ids(getActionQueue(data({ tasks: [done] }), [], TODAY, { showBlocked: true, sortBy: 'smart' }))).toEqual([]);
  });

  it('ranks by smart score, quickest effort, distress relief and unblocks', () => {
    const d = makeDistress({ id: 'd1', distressLevel: 3 });
    const projects = [makeProject({ id: 'p1', sourceDistressId: 'd1' }), makeProject({ id: 'p2' })];
    const more = [
      makeTask({ id: 'relief', projectId: 'p1', effort: 'L', priority: 'Low' }),
      makeTask({ id: 'plain', projectId: 'p2', effort: 'S', priority: 'Low' }),
      makeTask({ id: 'xs', projectId: 'p2', effort: 'XS', priority: 'Low' }),
      makeTask({ id: 'gate', projectId: 'p2', effort: 'L', priority: 'Low' }),
      makeTask({ id: 'a', projectId: 'p2', blockedByTaskIds: ['gate'] }),
      makeTask({ id: 'b', projectId: 'p2', blockedByTaskIds: ['gate'] }),
    ];
    const d0 = data({ tasks: more, projects, distress: [d] });
    const top = (sortBy: 'smart' | 'quick' | 'distress' | 'unblocks') => getActionQueue(d0, [], TODAY, { showBlocked: false, sortBy })[0].task.id;
    expect(top('quick')).toBe('xs');
    expect(top('distress')).toBe('relief');
    expect(top('unblocks')).toBe('gate');
    expect(top('smart')).toBe('relief');
  });

  it('breaks ties by the order the user arranged tasks in', () => {
    const t = [makeTask({ id: 'b', sortOrder: 2 }), makeTask({ id: 'a', sortOrder: 1 })];
    expect(ids(getActionQueue(data({ tasks: t }), [], TODAY))).toEqual(['a', 'b']);
  });
});

describe('getCounts', () => {
  it('counts ready, blocked, on-the-way, sitting, active distress and projects', () => {
    const c = getCounts(data({
      tasks: [
        makeTask({ id: 'r' }),
        makeTask({ id: 'blocked', blockedByOrderIds: ['o1'] }),
        makeTask({ id: 'done', completed: true }),
      ],
      orders: [
        makeOrder({ id: 'o1', status: 'Ordered' }),
        makeOrder({ id: 'o2', status: 'Needed' }),
        makeOrder({ id: 'o3', status: 'Delivered', deliveredDate: TODAY }),
        makeOrder({ id: 'o4', status: 'Returned' }),
      ],
      distress: [makeDistress({ id: 'd1' }), makeDistress({ id: 'd2', status: 'Resolved' })],
    }), TODAY);
    expect(c).toMatchObject({
      ready: 1, blocked: 1, onTheWay: 2, sitting: 0, activeDistress: 1, projects: 1,
    });
  });

  it('counts a delivered box as sitting from day zero while a task still waits on it', () => {
    const base = {
      orders: [makeOrder({ id: 'o1', status: 'Delivered', deliveredDate: TODAY })],
      tasks: [makeTask({ id: 't', blockedByOrderIds: ['o1'] })],
    };
    expect(getCounts(data(base), TODAY).sitting).toBe(1);
    expect(getCounts(data({ ...base, tasks: [makeTask({ id: 't', blockedByOrderIds: ['o1'], completed: true })] }), TODAY).sitting).toBe(0);
    expect(getSittingBoxes(data(base), [], TODAY)[0].daysSitting).toBe(0);
  });
});

describe('order filters and sort', () => {
  const orders = [
    makeOrder({ id: 'late', status: 'Ordered', expectedDeliveryDate: '2026-12-20' }),
    makeOrder({ id: 'soon', status: 'Shipped', expectedDeliveryDate: '2026-12-05' }),
    makeOrder({ id: 'undated', status: 'Needed' }),
    makeOrder({ id: 'sit', status: 'Delivered', deliveredDate: '2026-11-30' }),
    makeOrder({ id: 'done', status: 'Delivered', deliveredDate: '2026-11-01' }),
    makeOrder({ id: 'ret', status: 'Needs Return', returnByDate: '2026-12-30' }),
    makeOrder({ id: 'back', status: 'Returned' }),
  ];
  const tasks = [makeTask({ id: 't', blockedByOrderIds: ['sit'] })];
  const g = groupOrders(data({ orders, tasks }), [], TODAY);
  const cards = [...g.transit, ...g.delivered, ...g.needed, ...g.returns];

  it('sorts sitting first, returns, incoming by date (undated last), delivered, closed returns', () => {
    expect(sortOrderCards(cards).map((c) => c.order.id)).toEqual(['sit', 'ret', 'soon', 'late', 'undated', 'done', 'back']);
  });

  it('filters and counts each pill', () => {
    const only = (f: Parameters<typeof orderMatchesFilter>[1]) => cards.filter((c) => orderMatchesFilter(c, f)).map((c) => c.order.id).sort();
    expect(only('sitting')).toEqual(['sit']);
    expect(only('transit')).toEqual(['late', 'soon', 'undated']);
    expect(only('delivered')).toEqual(['done', 'sit']);
    expect(only('returns')).toEqual(['back', 'ret']);
    expect(orderFilterCounts(cards)).toEqual({
      all: 7, sitting: 1, transit: 3, delivered: 2, returns: 2,
    });
  });
});
