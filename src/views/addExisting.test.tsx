import {
  fireEvent, render, screen, within,
} from '@testing-library/react';
import App from '../App';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';
import { useDrawerStore } from '../drawer/useDrawerStore';
import { getProjectSteps } from '../store/selectors';

const s = () => usePunchlistStore.getState();
const data = () => ({
  projects: s().projects, distress: s().distress, orders: s().orders, tasks: s().tasks,
});

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activeTags: [] });
  useDrawerStore.setState({ item: null, savedAt: 0 });
});

const seed = () => {
  const a = s().addProject({ title: 'Entry' });
  const b = s().addProject({ title: 'Office' });
  s().addTask({ projectId: a, title: 'Patch drywall' });
  const loose = s().addTask({ projectId: null, title: 'Buy caulk' })!;
  const shelf = s().addTask({ projectId: b, title: 'Hang shelf' })!;
  const looseOrder = s().addOrder({ projectId: null, name: 'Caulk gun' })!;
  const sharedElsewhere = s().addOrder({ projectId: b, name: 'Brackets' })!;
  return {
    a, b, loose, shelf, looseOrder, sharedElsewhere,
  };
};

describe('assignTask', () => {
  it('moves a task to the end of the project and pulls the orders it waits on along', () => {
    const { a, b } = seed();
    const bracket = s().orders.find((o) => o.name === 'Brackets')!;
    const t = s().addTask({ projectId: b, title: 'Mount brackets', blockedByOrderIds: [bracket.id] })!;
    s().assignTask(t, a);
    expect(s().tasks.find((x) => x.id === t)!.projectId).toBe(a);
    expect(getProjectSteps(data(), a).map((x) => x.task.title)).toEqual(['Patch drywall', 'Mount brackets']);
    expect(s().orders.find((o) => o.id === bracket.id)).toMatchObject({ projectId: b, alsoUsedIn: [a] });
  });

  it('can unassign, and ignores same-project moves and unknown ids', () => {
    const { a, loose } = seed();
    s().assignTask(loose, a);
    const before = s().tasks;
    s().assignTask(loose, a);
    s().assignTask(loose, 'nope');
    s().assignTask('nope', a);
    expect(s().tasks).toBe(before);
    s().assignTask(loose, null);
    expect(s().tasks.find((x) => x.id === loose)!.projectId).toBeNull();
  });
});

describe('addOrderToProject', () => {
  it('an unassigned order adopts the project; others are shared; repeats and unknown ids do nothing', () => {
    const { a, b, looseOrder, sharedElsewhere } = seed();
    s().addOrderToProject(looseOrder, a);
    expect(s().orders.find((o) => o.id === looseOrder)).toMatchObject({ projectId: a, alsoUsedIn: [] });
    s().addOrderToProject(sharedElsewhere, a);
    expect(s().orders.find((o) => o.id === sharedElsewhere)).toMatchObject({ projectId: b, alsoUsedIn: [a] });
    const before = s().orders;
    s().addOrderToProject(sharedElsewhere, a);
    s().addOrderToProject(sharedElsewhere, 'nope');
    expect(s().orders.every((o, i) => o === before[i])).toBe(true);
  });
});

describe('Add existing on the project board', () => {
  const open = (project = /Entry/) => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Projects & Dependencies' }));
    fireEvent.click(within(screen.getByRole('complementary', { name: 'Projects' })).getByRole('button', { name: project }));
  };
  const panel = (summary: string) => {
    const el = screen.getByText(summary, { selector: 'summary' }).closest('details') as HTMLElement;
    return within(el);
  };

  it('lists tasks from elsewhere, items without a project first, and adds one without leaving the project', () => {
    const { a, loose } = seed();
    open();
    const tasks = panel('Add existing tasks');
    const rows = tasks.getAllByRole('listitem').map((li) => li.textContent);
    expect(rows).toEqual(['Buy caulkNo projectAdd', 'Hang shelfOfficeMove here']);
    expect(tasks.queryByText('Patch drywall')).not.toBeInTheDocument();

    fireEvent.click(tasks.getByRole('button', { name: 'Add Buy caulk' }));
    expect(s().tasks.find((t) => t.id === loose)!.projectId).toBe(a);
    // It now shows in this project's steps and left the picker.
    expect(screen.getByRole('button', { name: 'Buy caulk' })).toBeInTheDocument();
    expect(tasks.queryByRole('button', { name: 'Add Buy caulk' })).not.toBeInTheDocument();
  });

  it('moves a task out of another project', () => {
    const { a, b, shelf } = seed();
    open();
    fireEvent.click(panel('Add existing tasks').getByRole('button', { name: 'Add Hang shelf' }));
    expect(s().tasks.find((t) => t.id === shelf)!.projectId).toBe(a);
    expect(getProjectSteps(data(), b)).toEqual([]);
  });

  it('shares an order with this project without taking it from the others', () => {
    const { a, b, sharedElsewhere, looseOrder } = seed();
    open();
    const orders = panel('Add existing orders');
    expect(orders.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Caulk gunNo projectAdd', 'BracketsOfficeAdd']);

    fireEvent.click(orders.getByRole('button', { name: 'Add Brackets' }));
    expect(s().orders.find((o) => o.id === sharedElsewhere)).toMatchObject({ projectId: b, alsoUsedIn: [a] });
    fireEvent.click(orders.getByRole('button', { name: 'Add Caulk gun' }));
    expect(s().orders.find((o) => o.id === looseOrder)).toMatchObject({ projectId: a });
    expect(orders.getByText('No other orders to add.')).toBeInTheDocument();
    expect(screen.getAllByText('Shared from Office').length).toBeGreaterThan(0);
  });

  it('filters by name or by where it lives, and says when nothing matches', () => {
    seed();
    open();
    const tasks = panel('Add existing tasks');
    fireEvent.change(tasks.getByLabelText('Search existing tasks'), { target: { value: 'office' } });
    expect(tasks.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Hang shelfOfficeMove here']);
    fireEvent.change(tasks.getByLabelText('Search existing tasks'), { target: { value: 'zzz' } });
    expect(tasks.getByText('No matches.')).toBeInTheDocument();
  });

  it('leaves out completed tasks', () => {
    const { loose } = seed();
    s().toggleTask(loose);
    open();
    expect(panel('Add existing tasks').queryByText('Buy caulk')).not.toBeInTheDocument();
  });

  it('is not shown in the inbox, where there is no project to add to', () => {
    seed();
    open(/No project/);
    expect(screen.queryByText('Add existing tasks')).not.toBeInTheDocument();
    expect(screen.queryByText('Add existing orders')).not.toBeInTheDocument();
  });
});
