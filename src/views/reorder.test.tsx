import { fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';
import { useDrawerStore } from '../drawer/useDrawerStore';
import { getActionQueue, getProjectSteps } from '../store/selectors';
import { planMove, sortTasks } from '../domain/taskOrder';
import { TODAY, makeTask } from '../test/factories';

const s = () => usePunchlistStore.getState();
const data = () => ({
  projects: s().projects, distress: s().distress, orders: s().orders, tasks: s().tasks,
});
const titles = () => getProjectSteps(data(), s().projects[0].id).map((x) => x.task.title);

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activeTags: [] });
  useDrawerStore.setState({ item: null, savedAt: 0 });
});

const seed = () => {
  const pid = s().addProject({ title: 'Entry' });
  const a = s().addTask({ projectId: pid, title: 'A' })!;
  const b = s().addTask({ projectId: pid, title: 'B' })!;
  const c = s().addTask({ projectId: pid, title: 'C' })!;
  return {
    pid, a, b, c,
  };
};

describe('planMove / sortTasks', () => {
  const t = (id: string, sortOrder?: number, projectId: string | null = 'p') => makeTask({ id, projectId, sortOrder });

  it('sorts by sortOrder; legacy tasks keep stored order and come first', () => {
    expect(sortTasks([t('x', 5), t('l1'), t('y', 2), t('l2')]).map((x) => x.id)).toEqual(['l1', 'l2', 'y', 'x']);
  });

  it('moves down (lands after the target) and up (lands before it)', () => {
    const tasks = [t('a', 1), t('b', 2), t('c', 3)];
    // a moves down onto c -> b, c, a
    expect(Array.from(planMove(tasks, 'a', 'c'))).toEqual([['b', 1], ['c', 2], ['a', 3]]);
    // c moves up onto a -> c, a, b
    expect(Array.from(planMove(tasks, 'c', 'a'))).toEqual([['c', 1], ['a', 2], ['b', 3]]);
  });

  it('only returns tasks whose position changed', () => {
    const tasks = [t('a', 1), t('b', 2), t('c', 3), t('d', 4)];
    expect(Array.from(planMove(tasks, 'b', 'c').keys()).sort()).toEqual(['b', 'c']);
  });

  it('numbers legacy tasks on the first move', () => {
    const changes = planMove([t('a'), t('b'), t('c')], 'c', 'a');
    expect(Array.from(changes)).toEqual([['c', 1], ['a', 2], ['b', 3]]);
  });

  it('ignores moves across projects, onto itself, or with unknown ids', () => {
    const tasks = [t('a', 1, 'p'), t('b', 2, 'q')];
    expect(planMove(tasks, 'a', 'b').size).toBe(0);
    expect(planMove(tasks, 'a', 'a').size).toBe(0);
    expect(planMove(tasks, 'a', 'zzz').size).toBe(0);
  });

  it('works for unassigned tasks (null project)', () => {
    const tasks = [t('a', 1, null), t('b', 2, null)];
    expect(Array.from(planMove(tasks, 'b', 'a'))).toEqual([['b', 1], ['a', 2]]);
  });
});

describe('store ordering', () => {
  it('new tasks append after the existing order, even after a reorder', () => {
    const { pid, a, c } = seed();
    s().moveTask(c, a);
    expect(titles()).toEqual(['C', 'A', 'B']);
    s().addTask({ projectId: pid, title: 'D' });
    expect(titles()).toEqual(['C', 'A', 'B', 'D']);
  });

  it('moveTaskBy shifts one step and stops at the ends', () => {
    const { a, b, c } = seed();
    s().moveTaskBy(b, -1);
    expect(titles()).toEqual(['B', 'A', 'C']);
    s().moveTaskBy(b, -1);
    expect(titles()).toEqual(['B', 'A', 'C']);
    s().moveTaskBy(c, 1);
    expect(titles()).toEqual(['B', 'A', 'C']);
    s().moveTaskBy(a, 1);
    expect(titles()).toEqual(['B', 'C', 'A']);
  });

  it('only changes (and stamps) the tasks that moved, and leaves other projects alone', () => {
    const { a, b } = seed();
    const other = s().addProject({ title: 'Other' });
    s().addTask({ projectId: other, title: 'Z' });
    s().moveTaskBy(a, 1); // numbers everything once
    usePunchlistStore.setState({ tasks: s().tasks.map((t) => ({ ...t, updatedAt: 1 })) });
    const before = s().tasks;
    s().moveTaskBy(a, 1); // a and c swap
    const changed = s().tasks.filter((t, i) => t !== before[i]).map((t) => t.title);
    expect(changed.sort()).toEqual(['A', 'C']);
    expect(s().tasks.find((t) => t.id === b)!.updatedAt).toBe(1);
    expect(s().tasks.find((t) => t.title === 'A')!.updatedAt).toBeGreaterThan(1);
    expect(getProjectSteps(data(), other).map((x) => x.task.title)).toEqual(['Z']);
  });

  it('tasks in different steps cannot be reordered past each other (steps come from dependencies)', () => {
    const { pid, a, b } = seed();
    s().updateTask(b, { blockedByTaskIds: [a] }); // B is step 2, A and C are step 1
    s().moveTask(b, a);
    s().moveTaskBy(b, -1);
    s().moveTaskBy(a, 1); // A and C are the same step, so this swaps them
    expect(titles()).toEqual(['C', 'A', 'B']);
    expect(getProjectSteps(data(), pid)[2].ready).toBe(false);
    s().deleteTask(a); // B no longer waits, so it returns to step 1 at its own position
    expect(titles()).toEqual(['B', 'C']);
  });

  it('manual order breaks ties in Do right now', () => {
    const pid = s().addProject({ title: 'Entry' });
    const first = s().addTask({ projectId: pid, title: 'First' })!;
    s().addTask({ projectId: pid, title: 'Second' });
    expect(getActionQueue(data(), [], TODAY).map((q) => q.task.title)).toEqual(['First', 'Second']);
    s().moveTaskBy(first, 1);
    expect(getActionQueue(data(), [], TODAY).map((q) => q.task.title)).toEqual(['Second', 'First']);
  });

  it('keeps tasks without a sortOrder (saved before this feature) in their stored order', () => {
    const pid = s().addProject({ title: 'Entry' });
    usePunchlistStore.setState({
      tasks: [makeTask({ id: 'o1', projectId: pid, title: 'Old 1' }), makeTask({ id: 'o2', projectId: pid, title: 'Old 2' })],
    });
    expect(titles()).toEqual(['Old 1', 'Old 2']);
    s().addTask({ projectId: pid, title: 'New' });
    expect(titles()).toEqual(['Old 1', 'Old 2', 'New']);
  });
});

describe('reordering on the project board', () => {
  const open = () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Projects & Dependencies' }));
  };

  it('Move up / Move down change the order within the step', () => {
    seed();
    open();
    expect(screen.getByRole('button', { name: 'Move A up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move C down' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Move C up' }));
    expect(titles()).toEqual(['A', 'C', 'B']);
    const items = screen.getAllByRole('listitem').filter((li) => li.hasAttribute('draggable'));
    expect(within(items[1]).getByRole('button', { name: 'C' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { name: /^Step \d/ }).map((h) => h.textContent)).toEqual(['Step 1 · any order']);
  });

  it('does not open the drawer when the arrows are clicked', () => {
    seed();
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Move B up' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('drag and drop moves a task onto another', () => {
    seed();
    open();
    const items = () => screen.getAllByRole('listitem').filter((li) => li.hasAttribute('draggable'));
    const dataTransfer = { setData: vi.fn(), effectAllowed: '' };
    fireEvent.dragStart(items()[2], { dataTransfer }); // C
    fireEvent.dragOver(items()[0], { dataTransfer }); // over A
    fireEvent.drop(items()[0], { dataTransfer });
    expect(titles()).toEqual(['C', 'A', 'B']);
    expect(within(items()[0]).getByRole('button', { name: 'C' })).toBeInTheDocument();
  });

  it('ignores a drop that was not started from a task', () => {
    seed();
    open();
    const items = screen.getAllByRole('listitem').filter((li) => li.hasAttribute('draggable'));
    fireEvent.drop(items[0], { dataTransfer: { setData: vi.fn() } });
    expect(titles()).toEqual(['A', 'B', 'C']);
  });

  it('the inbox can be reordered too', () => {
    s().addTask({ projectId: null, title: 'L1' });
    s().addTask({ projectId: null, title: 'L2' });
    open();
    fireEvent.click(within(screen.getByRole('complementary', { name: 'Projects' })).getByRole('button', { name: /No project/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Move L2 up' }));
    expect(getProjectSteps(data(), null).map((x) => x.task.title)).toEqual(['L2', 'L1']);
  });
});
