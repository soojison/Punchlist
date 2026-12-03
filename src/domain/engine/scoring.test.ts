import { scoreBreakdown, smartScore } from './scoring';
import {
  TODAY, makeCtx, makeDistress, makeOrder, makeProject, makeTask,
} from '../../test/factories';
import { addDays } from '../../lib/date';

describe('smartScore', () => {
  it.each([
    ['Critical', 40], ['High', 30], ['Medium', 20], ['Low', 10],
  ] as const)('priority %s = %i (L effort, no distress)', (priority, pts) => {
    const t = makeTask({ priority });
    expect(smartScore(t, makeCtx({ tasks: [t] }))).toBe(pts);
  });

  it.each([['XS', 12], ['S', 8], ['M', 3], ['L', 0]] as const)(
    'quick-win %s = %i',
    (effort, pts) => {
      const t = makeTask({ effort });
      expect(scoreBreakdown(t, makeCtx({ tasks: [t] })).quickWin).toBe(pts);
    },
  );

  it.each([[3, 25], [2, 15], [1, 5]] as const)(
    'distress level %i boosts %i via project source',
    (level, pts) => {
      const t = makeTask();
      const ctx = makeCtx({
        tasks: [t],
        projects: [makeProject({ sourceDistressId: 'd1' })],
        distress: [makeDistress({ distressLevel: level })],
      });
      expect(scoreBreakdown(t, ctx).distress).toBe(pts);
    },
  );

  it('gives no distress boost without a source entry', () => {
    const t = makeTask();
    expect(scoreBreakdown(t, makeCtx({ tasks: [t] })).distress).toBe(0);
  });

  it('adds +8 per incomplete downstream task only', () => {
    const t = makeTask({ id: 'a' });
    const d1 = makeTask({ id: 'b', blockedByTaskIds: ['a'] });
    const d2 = makeTask({ id: 'c', blockedByTaskIds: ['a'] });
    const done = makeTask({ id: 'd', blockedByTaskIds: ['a'], completed: true });
    expect(scoreBreakdown(t, makeCtx({ tasks: [t, d1, d2, done] })).bottleneck).toBe(16);
  });

  it('return task: +15 baseline, +35 within 7 days (inclusive) or overdue', () => {
    const rt = makeTask({ isReturnTask: true, linkedOrderId: 'o1' });
    const score = (returnByDate: string | null) => scoreBreakdown(
      rt,
      makeCtx({
        tasks: [rt],
        orders: [makeOrder({ status: 'Needs Return', returnByDate })],
      }),
    ).returnUrgency;
    expect(score(addDays(TODAY, 8))).toBe(15);
    expect(score(addDays(TODAY, 7))).toBe(35);
    expect(score(addDays(TODAY, -2))).toBe(35);
    expect(score(null)).toBe(15);
  });

  it('non-return tasks never get return urgency', () => {
    const t = makeTask();
    expect(scoreBreakdown(t, makeCtx({ tasks: [t] })).returnUrgency).toBe(0);
  });

  it('sums every term', () => {
    const t = makeTask({ id: 'a', priority: 'High', effort: 'XS' });
    const d = makeTask({ id: 'b', blockedByTaskIds: ['a'] });
    const ctx = makeCtx({
      tasks: [t, d],
      projects: [makeProject({ sourceDistressId: 'd1' })],
      distress: [makeDistress({ distressLevel: 3 })],
    });
    expect(smartScore(t, ctx)).toBe(30 + 25 + 8 + 12);
  });
});
