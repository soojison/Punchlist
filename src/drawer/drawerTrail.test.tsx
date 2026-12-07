import { act, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { useDrawerStore } from './useDrawerStore';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';

const s = () => usePunchlistStore.getState();
const drawer = () => useDrawerStore.getState();

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activity: [], activeTags: [] });
  useDrawerStore.setState({ item: null, history: [], focusTaskId: null, projectPageRequest: null, savedAt: 0 });
});

const seed = () => {
  const pid = s().addProject({ title: 'Attic' });
  const t1 = s().addTask({ projectId: pid, title: 'Buy baffles' })!;
  const t2 = s().addTask({ projectId: pid, title: 'Install baffles', blockedByTaskIds: [t1] })!;
  return { pid, t1, t2 };
};

describe('drawer trail', () => {
  it('opening from the page starts fresh; opening from inside adds to the trail', () => {
    const { pid, t1 } = seed();
    act(() => drawer().open('task', t1));
    expect(drawer().history).toEqual([]);
    act(() => drawer().open('project', pid));
    expect(drawer().history).toEqual([{ kind: 'task', id: t1 }]);
    act(() => drawer().open('project', pid));
    expect(drawer().history).toHaveLength(1);
    act(() => drawer().close());
    act(() => drawer().open('task', t1));
    expect(drawer().history).toEqual([]);
  });

  it('the chevron goes back one drawer at a time and closes on the first', () => {
    const { t1, pid, t2 } = seed();
    act(() => drawer().open('task', t1));
    render(<App />);
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Task details' })).getByRole('button', { name: 'Attic' }));
    expect(screen.getByRole('dialog', { name: 'Project details' })).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Project details' })).getByRole('button', { name: /Install baffles/ }));
    expect(drawer().item).toEqual({ kind: 'task', id: t2 });
    expect(drawer().history).toHaveLength(2);
    const back = () => fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Back' }));
    back();
    expect(drawer().item).toEqual({ kind: 'project', id: pid });
    back();
    expect(drawer().item).toEqual({ kind: 'task', id: t1 });
    back();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('Esc and tapping outside close everything', () => {
    const { t1, pid } = seed();
    act(() => { drawer().open('task', t1); drawer().open('project', pid); });
    const { container } = render(<App />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(drawer().item).toBeNull();
    expect(drawer().history).toEqual([]);
    act(() => { drawer().open('task', t1); drawer().open('project', pid); });
    fireEvent.mouseDown(container.ownerDocument.querySelector('div.fixed.inset-0.z-30')!);
    expect(drawer().item).toBeNull();
    expect(drawer().history).toEqual([]);
  });

  it('deleting the open item returns to the previous one', () => {
    const { t1, pid } = seed();
    act(() => { drawer().open('project', pid); drawer().open('task', t1); });
    render(<App />);
    act(() => s().deleteTask(t1));
    expect(drawer().item).toEqual({ kind: 'project', id: pid });
  });
});
