import {
  act, fireEvent, render, screen, within,
} from '@testing-library/react';
import type { MockInstance } from 'vitest';
import App from '../App';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';
import { useDrawerStore } from '../drawer/useDrawerStore';
import {
  clearAllWithConfirm, deleteOrderWithConfirm, deleteProjectWithConfirm,
} from './deleteWithConfirm';

const s = () => usePunchlistStore.getState();
let confirmSpy: MockInstance<typeof window.confirm>;

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activeTags: [] });
  useDrawerStore.setState({ item: null, savedAt: 0 });
  confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => { confirmSpy.mockRestore(); });

const seed = () => {
  const pid = s().addProject({ title: 'Entry' });
  const a = s().addTask({ projectId: pid, title: 'Patch drywall' })!;
  const b = s().addTask({ projectId: pid, title: 'Mount hooks', blockedByTaskIds: [a] })!;
  const oid = s().addOrder({ projectId: pid, name: 'Anchors', status: 'Delivered' })!;
  return {
    pid, a, b, oid,
  };
};

describe('deleting from Do right now', () => {
  it('asks first, warns about tasks that become unblocked, and deletes on OK', () => {
    const { a, b } = seed();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Patch drywall' }));
    expect(confirmSpy).toHaveBeenCalledWith('Delete "Patch drywall"? 1 task waiting on it will become unblocked.');
    expect(s().tasks.some((t) => t.id === a)).toBe(false);
    expect(s().tasks.find((t) => t.id === b)!.blockedByTaskIds).toEqual([]);
    // The dependent is now ready and shows up in the queue.
    expect(screen.getByLabelText('Complete Mount hooks')).toBeInTheDocument();
  });

  it('keeps the task when the user cancels', () => {
    const { a } = seed();
    confirmSpy.mockReturnValue(false);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Patch drywall' }));
    expect(s().tasks.some((t) => t.id === a)).toBe(true);
  });

  it('does not open the drawer when the trash button is clicked', () => {
    seed();
    confirmSpy.mockReturnValue(false);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Patch drywall' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('deleting from the drawer', () => {
  it('deletes a task and closes the drawer', () => {
    const { a } = seed();
    render(<App />);
    act(() => useDrawerStore.getState().open('task', a));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(s().tasks.some((t) => t.id === a)).toBe(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('deletes an order, its return task, and releases waiting tasks', () => {
    const { b, oid } = seed();
    s().updateTask(b, { blockedByOrderIds: [oid] });
    s().flagForReturn(oid);
    render(<App />);
    act(() => useDrawerStore.getState().open('order', oid));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(confirmSpy).toHaveBeenCalledWith('Delete "Anchors"? 1 task will stop waiting on it.');
    expect(s().orders).toHaveLength(0);
    expect(s().tasks.some((t) => t.isReturnTask)).toBe(false);
    expect(s().tasks.find((t) => t.id === b)!.blockedByOrderIds).toEqual([]);
  });

  it('deletes a project with its tasks and orders', () => {
    const { pid } = seed();
    render(<App />);
    act(() => useDrawerStore.getState().open('project', pid));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(confirmSpy).toHaveBeenCalledWith('Delete project "Entry" along with its 2 tasks and 1 order?');
    expect(s()).toMatchObject({ projects: [], tasks: [], orders: [] });
  });

  it('deletes a distress entry', () => {
    const id = s().addDistress({ title: 'Squeaky door' });
    render(<App />);
    act(() => useDrawerStore.getState().open('distress', id));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(s().distress).toHaveLength(0);
  });
});

describe('delete all data', () => {
  it('clears everything after confirmation from the ⋯ menu', () => {
    seed();
    s().addDistress({ title: 'D' });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete all data…' }));
    expect(confirmSpy.mock.calls[0][0]).toMatch(/Delete everything \(1 project, 2 tasks, 1 order, 1 distress entry\)/);
    expect(s()).toMatchObject({
      projects: [], tasks: [], orders: [], distress: [],
    });
    expect(screen.getByText(/Nothing here yet/)).toBeInTheDocument();
  });

  it('does nothing when cancelled or already empty', () => {
    seed();
    confirmSpy.mockReturnValue(false);
    expect(clearAllWithConfirm()).toBe(false);
    expect(s().tasks).toHaveLength(2);

    usePunchlistStore.setState(emptyData());
    confirmSpy.mockReturnValue(true);
    confirmSpy.mockClear();
    expect(clearAllWithConfirm()).toBe(false);
    expect(confirmSpy).not.toHaveBeenCalled();
  });
});

describe('helpers on missing ids', () => {
  it('return false without asking', () => {
    expect(deleteOrderWithConfirm('nope')).toBe(false);
    expect(deleteProjectWithConfirm('nope')).toBe(false);
    expect(confirmSpy).not.toHaveBeenCalled();
  });
});
