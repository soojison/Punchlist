import {
  act, fireEvent, render, screen, within,
} from '@testing-library/react';
import App from '../App';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';
import { useDrawerStore } from '../drawer/useDrawerStore';
import { groupOrders } from '../store/selectors';
import { TODAY } from '../test/factories';
import { optionLabels, pickOption } from '../test/combobox';

const s = () => usePunchlistStore.getState();
const data = () => ({
  projects: s().projects, distress: s().distress, orders: s().orders, tasks: s().tasks,
});
const drawer = () => screen.getByRole('dialog', { name: /details/ });
const sidebar = () => within(screen.getByRole('complementary', { name: 'Projects' }));

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activeTags: [] });
  useDrawerStore.setState({ item: null, savedAt: 0 });
});

describe('creating items without a project', () => {
  it('store accepts null, rejects unknown ids', () => {
    expect(s().addTask({ projectId: null, title: 'Buy sealant' })).not.toBeNull();
    expect(s().addOrder({ projectId: null, name: 'Sealant', alsoUsedIn: ['x'] })).not.toBeNull();
    expect(s().addTask({ projectId: 'nope', title: 'x' })).toBeNull();
    expect(s().addOrder({ projectId: 'nope', name: 'x' })).toBeNull();
    expect(s().orders[0]).toMatchObject({ projectId: null, alsoUsedIn: [] });
  });

  it('shows an unassigned task in the queue as "No project" and an unassigned order in Orders', () => {
    s().addTask({ projectId: null, title: 'Buy sealant' });
    s().addOrder({ projectId: null, name: 'Sealant' });
    render(<App />);
    expect(screen.getByLabelText('Complete Buy sealant')).toBeInTheDocument();
    expect(screen.getByText('No project')).toBeInTheDocument();
    expect(groupOrders(data(), [], TODAY).needed[0].projects).toEqual([]);
  });

  it('Quick add creates tasks and orders with no project by default', () => {
    s().addProject({ title: 'Entry' });
    render(<App />);
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    const dialog = screen.getByRole('dialog', { name: 'Quick Add' });
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Task' }));
    expect(within(dialog).getByRole('combobox', { name: 'Project' })).toHaveValue('No project (add to one later)');
    fireEvent.change(within(dialog).getByLabelText('Task'), { target: { value: 'Pick up caulk' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add task' }));
    expect(s().tasks[0]).toMatchObject({ title: 'Pick up caulk', projectId: null });

    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    const again = screen.getByRole('dialog', { name: 'Quick Add' });
    fireEvent.click(within(again).getByRole('tab', { name: 'Order / Item' }));
    fireEvent.change(within(again).getByLabelText('Item'), { target: { value: 'Caulk gun' } });
    fireEvent.click(within(again).getByRole('button', { name: 'Add order' }));
    expect(s().orders[0]).toMatchObject({ name: 'Caulk gun', projectId: null });
  });

  it('Quick add can still pick a project', () => {
    const pid = s().addProject({ title: 'Entry' });
    render(<App />);
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    const dialog = screen.getByRole('dialog', { name: 'Quick Add' });
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Task' }));
    pickOption('Project', 'Entry', dialog);
    fireEvent.change(within(dialog).getByLabelText('Task'), { target: { value: 'Patch' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add task' }));
    expect(s().tasks[0].projectId).toBe(pid);
  });
});

describe('adding to a project later', () => {
  it('assigns a task from its drawer and pulls the orders it waits on into the project', () => {
    const pid = s().addProject({ title: 'Entry' });
    const oid = s().addOrder({ projectId: null, name: 'Anchors' })!;
    const tid = s().addTask({ projectId: null, title: 'Mount hooks', blockedByOrderIds: [oid] })!;
    render(<App />);
    act(() => useDrawerStore.getState().open('task', tid));
    pickOption('Project', 'Entry', drawer());
    expect(s().tasks[0].projectId).toBe(pid);
    expect(s().orders[0]).toMatchObject({ projectId: pid, alsoUsedIn: [] });

    pickOption('Project', 'No project', drawer());
    expect(s().tasks[0].projectId).toBeNull();
  });

  it('assigns an order from its drawer, then unassigns it by removing the project', () => {
    const pid = s().addProject({ title: 'Entry' });
    const oid = s().addOrder({ projectId: null, name: 'Anchors' })!;
    render(<App />);
    act(() => useDrawerStore.getState().open('order', oid));
    expect(within(drawer()).getByText('Not in a project yet.')).toBeInTheDocument();
    pickOption('Add to a project', 'Entry', drawer());
    expect(s().orders[0]).toMatchObject({ projectId: pid, alsoUsedIn: [] });

    fireEvent.click(within(drawer()).getByRole('button', { name: 'Remove from Entry' }));
    expect(s().orders[0]).toMatchObject({ projectId: null, alsoUsedIn: [] });
  });

  it('removing the home project of a shared order promotes the next one', () => {
    const a = s().addProject({ title: 'A' });
    const b = s().addProject({ title: 'B' });
    const oid = s().addOrder({ projectId: a, name: 'X', alsoUsedIn: [b] })!;
    render(<App />);
    act(() => useDrawerStore.getState().open('order', oid));
    fireEvent.click(within(drawer()).getByRole('button', { name: 'Remove from A' }));
    expect(s().orders[0]).toMatchObject({ projectId: b, alsoUsedIn: [] });
  });

  it('a task from a project joins an unassigned order when it starts waiting on it', () => {
    const pid = s().addProject({ title: 'Entry' });
    const oid = s().addOrder({ projectId: null, name: 'Anchors' })!;
    const tid = s().addTask({ projectId: pid, title: 'Mount hooks' })!;
    render(<App />);
    act(() => useDrawerStore.getState().open('task', tid));
    expect(optionLabels('Add blocker', drawer())).toContain('Order: Anchors (no project)');
    pickOption('Add blocker', 'Order: Anchors (no project)', drawer());
    expect(s().orders[0]).toMatchObject({ projectId: pid });
    expect(s().tasks[0].blockedByOrderIds).toEqual([oid]);
  });

  it('unassigned tasks can block each other, but not tasks of a project', () => {
    const pid = s().addProject({ title: 'Entry' });
    const a = s().addTask({ projectId: null, title: 'Loose A' })!;
    s().addTask({ projectId: null, title: 'Loose B' });
    s().addTask({ projectId: pid, title: 'In project' });
    render(<App />);
    act(() => useDrawerStore.getState().open('task', a));
    const labels = optionLabels('Add blocker', drawer());
    expect(labels).toContain('Task: Loose B');
    expect(labels).not.toContain('Task: In project');
  });

  it('deleting a project leaves unassigned items alone', () => {
    const pid = s().addProject({ title: 'Entry' });
    s().addTask({ projectId: pid, title: 'In project' });
    s().addTask({ projectId: null, title: 'Loose' });
    s().addOrder({ projectId: null, name: 'Loose order' });
    s().deleteProject(pid);
    expect(s().tasks.map((t) => t.title)).toEqual(['Loose']);
    expect(s().orders).toHaveLength(1);
  });
});

describe('projects sidebar', () => {
  const open = () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Projects & Dependencies' }));
  };

  it('lists the inbox and every project and switches with one click', () => {
    const a = s().addProject({ title: 'Entry' });
    const b = s().addProject({ title: 'Office' });
    s().addTask({ projectId: a, title: 'Patch drywall' });
    s().addTask({ projectId: b, title: 'Hang shelf' });
    s().addTask({ projectId: null, title: 'Loose task' });
    open();

    const side = sidebar();
    expect(side.getAllByRole('button').map((b2) => b2.textContent)).toEqual(['No project1', 'Entry1', 'Office1']);
    // Defaults to the first project.
    expect(side.getByRole('button', { name: /Entry/ })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('button', { name: 'Patch drywall' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hang shelf' })).not.toBeInTheDocument();

    fireEvent.click(side.getByRole('button', { name: /Office/ }));
    expect(screen.getByRole('button', { name: 'Hang shelf' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Patch drywall' })).not.toBeInTheDocument();
    expect(side.getByRole('button', { name: /Office/ })).toHaveAttribute('aria-current', 'true');
    expect(side.getByRole('button', { name: /Entry/ })).not.toHaveAttribute('aria-current');

    fireEvent.click(side.getByRole('button', { name: /No project/ }));
    expect(screen.getByText('Loose task')).toBeInTheDocument();
    expect(screen.getByText(/Tasks and orders without a project live here/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete project' })).not.toBeInTheDocument();
  });

  it('adds tasks and orders to the inbox from the board', () => {
    s().addProject({ title: 'Entry' });
    open();
    fireEvent.click(sidebar().getByRole('button', { name: /No project/ }));
    fireEvent.click(screen.getByText('Add task', { selector: 'summary' }));
    fireEvent.change(screen.getByLabelText('Task'), { target: { value: 'Call plumber' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }));
    expect(s().tasks[0]).toMatchObject({ title: 'Call plumber', projectId: null });
    expect(screen.getAllByText('Call plumber').length).toBeGreaterThan(0);
  });

  it('creates a project from the sidebar and selects it', () => {
    open();
    expect(screen.queryByLabelText('New project tags')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('New project name'), { target: { value: 'Garage shelves' } });
    fireEvent.change(screen.getByLabelText('New project tags'), { target: { value: 'garage' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(s().projects[0]).toMatchObject({ title: 'Garage shelves', tags: ['#garage'] });
    expect(sidebar().getByRole('button', { name: /Garage shelves/ })).toHaveAttribute('aria-current', 'true');
  });

  it('with no projects yet the inbox is shown and selected', () => {
    s().addTask({ projectId: null, title: 'Loose task' });
    open();
    expect(sidebar().getByRole('button', { name: /No project/ })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByText(/No projects yet\./)).toBeInTheDocument();
    expect(screen.getByText('Loose task')).toBeInTheDocument();
  });
});
