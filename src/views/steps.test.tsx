import {
  act, fireEvent, render, screen, within,
} from '@testing-library/react';
import App from '../App';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';
import { useDrawerStore } from '../drawer/useDrawerStore';
import { getProjectSteps } from '../store/selectors';
import { sortByStep, taskLevels } from '../domain/taskOrder';
import { makeTask } from '../test/factories';

const s = () => usePunchlistStore.getState();
const data = () => ({
  projects: s().projects, distress: s().distress, orders: s().orders, tasks: s().tasks,
});

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activeTags: [] });
  useDrawerStore.setState({ item: null, savedAt: 0 });
});

const t = (id: string, deps: string[] = [], over = {}) => makeTask({ id, blockedByTaskIds: deps, ...over });
const lv = (tasks: ReturnType<typeof t>[]) => Object.fromEntries(taskLevels(tasks));

describe('taskLevels', () => {
  it('tasks with no prerequisites are all in the first step', () => {
    expect(lv([t('a'), t('b'), t('c')])).toEqual({ a: 0, b: 0, c: 0 });
  });

  it('a task is one step after its latest prerequisite (chains and diamonds)', () => {
    expect(lv([t('a'), t('b', ['a']), t('c', ['b'])])).toEqual({ a: 0, b: 1, c: 2 });
    expect(lv([t('a'), t('b', ['a']), t('c', ['a']), t('d', ['b', 'c'])])).toEqual({
      a: 0, b: 1, c: 1, d: 2,
    });
    expect(lv([t('a'), t('b'), t('c', ['a', 'b'])]).c).toBe(1);
  });

  it('does not depend on the order tasks are listed in', () => {
    expect(lv([t('c', ['b']), t('b', ['a']), t('a')])).toEqual({ c: 2, b: 1, a: 0 });
  });

  it('order blockers, completed prerequisites and prerequisites outside the list do not change the step', () => {
    expect(lv([t('a', [], { blockedByOrderIds: ['o1'] })]).a).toBe(0);
    expect(lv([t('a', ['elsewhere'])]).a).toBe(0);
    expect(lv([t('a', [], { completed: true }), t('b', ['a'])]).b).toBe(1);
  });

  it('survives a cycle instead of looping', () => {
    expect(() => taskLevels([t('a', ['b']), t('b', ['a'])])).not.toThrow();
  });

  it('sortByStep orders by step, then keeps the user order inside a step', () => {
    const tasks = [t('c', ['a'], { sortOrder: 1 }), t('b', [], { sortOrder: 2 }), t('a', [], { sortOrder: 3 })];
    expect(sortByStep(tasks).map((x) => x.id)).toEqual(['b', 'a', 'c']);
  });
});

describe('getProjectSteps', () => {
  it('numbers steps from dependencies and flags parallel tasks and step edges', () => {
    const pid = s().addProject({ title: 'P' });
    const a = s().addTask({ projectId: pid, title: 'A' })!;
    s().addTask({ projectId: pid, title: 'B' });
    s().addTask({ projectId: pid, title: 'C', blockedByTaskIds: [a] });
    const steps = getProjectSteps(data(), pid);
    expect(steps.map((x) => [x.task.title, x.step, x.stepSize, x.firstInStep, x.lastInStep])).toEqual([
      ['A', 1, 2, true, false],
      ['B', 1, 2, false, true],
      ['C', 2, 1, true, true],
    ]);
  });

  it('a task that only waits on a delivery is still step 1', () => {
    const pid = s().addProject({ title: 'P' });
    const o = s().addOrder({ projectId: pid, name: 'Anchors' })!;
    s().addTask({ projectId: pid, title: 'Mount', blockedByOrderIds: [o] });
    s().addTask({ projectId: pid, title: 'Paint' });
    expect(getProjectSteps(data(), pid).map((x) => x.step)).toEqual([1, 1]);
  });
});

describe('steps on the project board', () => {
  const open = () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Projects & Dependencies' }));
  };
  const headings = () => screen.getAllByRole('heading', { name: /^Step \d/ }).map((h) => h.textContent);
  const seed = () => {
    const pid = s().addProject({ title: 'Entry' });
    const a = s().addTask({ projectId: pid, title: 'Patch drywall' })!;
    const b = s().addTask({ projectId: pid, title: 'Buy hooks' })!;
    const c = s().addTask({ projectId: pid, title: 'Paint wall', blockedByTaskIds: [a] })!;
    return {
      pid, a, b, c,
    };
  };

  it('independent tasks share Step 1 ("any order"); only a dependent task gets Step 2', () => {
    seed();
    open();
    expect(headings()).toEqual(['Step 1 · any order', 'Step 2']);
    const items = screen.getAllByRole('listitem').filter((li) => li.hasAttribute('draggable'));
    expect(items.map((li) => within(li).getAllByRole('button')[0].textContent)).toEqual(['Patch drywall', 'Buy hooks', 'Paint wall']);
    // No per-task "Step N" label that would make Buy hooks look like step 2.
    expect(screen.queryByText(/^Step 2$/, { selector: 'span' })).not.toBeInTheDocument();
  });

  it('adding a blocker moves a task down a step, removing it moves it back', () => {
    const { b, a } = seed();
    open();
    act(() => { s().updateTask(b, { blockedByTaskIds: [a] }); });
    expect(headings()).toEqual(['Step 1', 'Step 2 · any order']);
    act(() => { s().updateTask(b, { blockedByTaskIds: [] }); });
    expect(headings()).toEqual(['Step 1 · any order', 'Step 2']);
  });

  it('a single task with nothing around it is just "Step 1"', () => {
    const pid = s().addProject({ title: 'Entry' });
    s().addTask({ projectId: pid, title: 'Only' });
    open();
    expect(headings()).toEqual(['Step 1']);
  });

  it('arrows are disabled at the edge of a step and never cross into another step', () => {
    seed();
    open();
    expect(screen.getByRole('button', { name: 'Move Patch drywall up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Buy hooks down' })).toBeDisabled(); // last of step 1
    expect(screen.getByRole('button', { name: 'Move Paint wall up' })).toBeDisabled(); // alone in step 2
    expect(screen.getByRole('button', { name: 'Move Paint wall down' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Buy hooks up' })).toBeEnabled();
  });

  it('dragging onto a task in a different step does nothing', () => {
    const { pid, c } = seed();
    open();
    const items = () => screen.getAllByRole('listitem').filter((li) => li.hasAttribute('draggable'));
    const dataTransfer = { setData: vi.fn(), effectAllowed: '' };
    fireEvent.dragStart(items()[2], { dataTransfer }); // Paint wall (step 2)
    fireEvent.dragOver(items()[0], { dataTransfer });
    fireEvent.drop(items()[0], { dataTransfer });
    expect(getProjectSteps(data(), pid).map((x) => x.task.title)).toEqual(['Patch drywall', 'Buy hooks', 'Paint wall']);
    s().moveTask(c, items().length ? s().tasks[0].id : '');
    expect(getProjectSteps(data(), pid).map((x) => x.task.title)).toEqual(['Patch drywall', 'Buy hooks', 'Paint wall']);
  });

  it('reordering inside a parallel step works and keeps the step', () => {
    const { pid } = seed();
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Move Buy hooks up' }));
    expect(getProjectSteps(data(), pid).map((x) => x.task.title)).toEqual(['Buy hooks', 'Patch drywall', 'Paint wall']);
    expect(headings()).toEqual(['Step 1 · any order', 'Step 2']);
  });
});
