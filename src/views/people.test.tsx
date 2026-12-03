import { act, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';
import { useDrawerStore } from '../drawer/useDrawerStore';
import { useSession } from '../sync/session';
import { optionLabels, pickOption } from '../test/combobox';

const s = () => usePunchlistStore.getState();
const sam = { uid: 'u1', name: 'Sam' };
const alex = { uid: 'u2', name: 'Alex' };

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activity: [], activeTags: [] });
  useDrawerStore.setState({ item: null, savedAt: 0 });
  useSession.setState({ me: sam, people: [sam, alex] });
});
afterEach(() => { useSession.setState({ me: null, people: [] }); });

const seed = () => {
  const pid = s().addProject({ title: 'Entry' });
  const mine = s().addTask({ projectId: pid, title: 'Mine task' })!;
  const theirs = s().addTask({ projectId: pid, title: 'Alex task' })!;
  s().addTask({ projectId: pid, title: 'Loose task' });
  act(() => {
    s().updateTask(mine, { assigneeId: 'u1' });
    s().updateTask(theirs, { assigneeId: 'u2' });
  });
  return { mine, theirs };
};

describe('assignment', () => {
  it('offers Unassigned plus every member and saves the choice', () => {
    const { theirs } = seed();
    act(() => useDrawerStore.getState().open('task', theirs));
    render(<App />);
    const dlg = screen.getByRole('dialog', { name: /details/ });
    // The effort and priority <select>s also expose options inside the drawer.
    expect(optionLabels('Assigned to', dlg).slice(0, 3)).toEqual(['Unassigned', 'Sam (you)', 'Alex']);
    pickOption('Assigned to', 'Unassigned', dlg);
    expect(s().tasks.find((t) => t.id === theirs)!.assigneeId).toBeNull();
  });

  it('hides the picker when there are no members (signed out)', () => {
    const { mine } = seed();
    useSession.setState({ me: null, people: [] });
    act(() => useDrawerStore.getState().open('task', mine));
    render(<App />);
    expect(screen.queryByRole('combobox', { name: 'Assigned to' })).not.toBeInTheDocument();
  });

  it('filters Do right now by Mine / Unassigned / Everyone', () => {
    seed();
    render(<App />);
    const has = (t: string) => screen.queryByLabelText(`Complete ${t}`) !== null;
    expect([has('Mine task'), has('Alex task'), has('Loose task')]).toEqual([true, true, true]);
    fireEvent.click(screen.getByRole('button', { name: 'Mine' }));
    expect([has('Mine task'), has('Alex task'), has('Loose task')]).toEqual([true, false, false]);
    fireEvent.click(screen.getByRole('button', { name: 'Unassigned' }));
    expect([has('Mine task'), has('Alex task'), has('Loose task')]).toEqual([false, false, true]);
    fireEvent.click(screen.getByRole('button', { name: 'Everyone' }));
    expect(has('Alex task')).toBe(true);
  });

  it('shows no filter buttons without members', () => {
    seed();
    useSession.setState({ me: null, people: [] });
    render(<App />);
    expect(screen.queryByRole('button', { name: 'Mine' })).not.toBeInTheDocument();
  });
});

describe('attribution and activity', () => {
  it('shows who added and who finished a task, and its history', () => {
    const pid = s().addProject({ title: 'P' });
    const id = s().addTask({ projectId: pid, title: 'Paint' })!;
    useSession.setState({ me: alex });
    act(() => s().toggleTask(id));
    act(() => useDrawerStore.getState().open('task', id));
    render(<App />);
    const dlg = screen.getByRole('dialog', { name: /details/ });
    expect(within(dlg).getByText(/Added by Sam/)).toBeInTheDocument();
    expect(within(dlg).getByText(/Done by You/)).toBeInTheDocument();
    const log = within(dlg).getByRole('list', { name: 'Activity' });
    expect(within(log).getByText(/added this task/)).toBeInTheDocument();
    expect(within(log).getByText(/marked it done/)).toBeInTheDocument();
  });

  it('lists everything on the Activity tab', () => {
    s().addProject({ title: 'Garage' });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Activity' }));
    expect(screen.getByText(/added this project/)).toBeInTheDocument();
    expect(screen.getByText(/: Garage/)).toBeInTheDocument();
  });
});
