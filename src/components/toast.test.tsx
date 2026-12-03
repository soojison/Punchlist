import { act, render, screen } from '@testing-library/react';
import Toaster, { TOAST_MS } from './Toaster';
import { useToast } from './toast';
import { completeTaskWithToast, setOrderStatusWithToast } from '../lib/actions';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';

const s = () => usePunchlistStore.getState();
beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activity: [], activeTags: [] });
  useToast.setState({ toast: null });
});
afterEach(() => { vi.useRealTimers(); });

describe('Toaster', () => {
  it('shows a toast and dismisses it after five seconds', () => {
    vi.useFakeTimers();
    render(<Toaster />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    act(() => useToast.getState().show('Saved', 'All good'));
    expect(screen.getByRole('status')).toHaveTextContent('SavedAll good');
    act(() => { vi.advanceTimersByTime(TOAST_MS - 1); });
    expect(screen.getByRole('status')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1); });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('restarts the timer when a new toast replaces the old one', () => {
    vi.useFakeTimers();
    render(<Toaster />);
    act(() => useToast.getState().show('One'));
    act(() => { vi.advanceTimersByTime(TOAST_MS - 100); });
    act(() => useToast.getState().show('One'));
    act(() => { vi.advanceTimersByTime(200); });
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('can be dismissed by hand', () => {
    render(<Toaster />);
    act(() => useToast.getState().show('Hi'));
    act(() => screen.getByRole('button', { name: 'Dismiss' }).click());
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

describe('completeTaskWithToast', () => {
  const setup = () => {
    const pid = s().addProject({ title: 'Entry' });
    const a = s().addTask({ projectId: pid, title: 'Patch' })!;
    const b = s().addTask({ projectId: pid, title: 'Paint', blockedByTaskIds: [a] })!;
    return { pid, a, b };
  };

  it('reports what the task unlocked', () => {
    const { a } = setup();
    completeTaskWithToast(a);
    expect(useToast.getState().toast).toMatchObject({ kind: 'unlock', title: 'Unlocked 1 downstream task!', subtitle: 'Ready now: Paint' });
  });

  it('celebrates when the last step of a project is done', () => {
    const { a, b } = setup();
    completeTaskWithToast(a);
    completeTaskWithToast(b);
    expect(useToast.getState().toast).toMatchObject({ kind: 'celebrate', title: 'Project Complete!' });
  });

  it('says plainly when nothing unlocked, and stays quiet on reopen', () => {
    const pid = s().addProject({ title: 'P' });
    s().addTask({ projectId: pid, title: 'Keep open' });
    const lone = s().addTask({ projectId: pid, title: 'Lone' })!;
    completeTaskWithToast(lone);
    expect(useToast.getState().toast).toMatchObject({ kind: 'success', title: 'Task completed', subtitle: 'Lone' });
    useToast.setState({ toast: null });
    completeTaskWithToast(lone);
    expect(useToast.getState().toast).toBeNull();
    expect(s().tasks.find((t) => t.id === lone)!.completed).toBe(false);
  });

  it('does nothing for an unknown id', () => {
    completeTaskWithToast('nope');
    expect(useToast.getState().toast).toBeNull();
  });
});

describe('setOrderStatusWithToast', () => {
  it('reports tasks unlocked by a delivery', () => {
    const pid = s().addProject({ title: 'P' });
    const oid = s().addOrder({ projectId: pid, name: 'Anchors', status: 'Ordered' })!;
    s().addTask({ projectId: pid, title: 'Mount', blockedByOrderIds: [oid] });
    setOrderStatusWithToast(oid, 'Delivered');
    expect(useToast.getState().toast).toMatchObject({ kind: 'unlock', title: 'Package Delivered · 1 Task Unlocked!' });
    expect(s().orders[0].status).toBe('Delivered');
  });

  it('confirms a delivery that unlocks nothing, and is quiet for other statuses', () => {
    const pid = s().addProject({ title: 'P' });
    const oid = s().addOrder({ projectId: pid, name: 'Lamp', status: 'Needed' })!;
    setOrderStatusWithToast(oid, 'Ordered');
    expect(useToast.getState().toast).toBeNull();
    setOrderStatusWithToast(oid, 'Delivered');
    expect(useToast.getState().toast).toMatchObject({ title: 'Marked as Delivered', subtitle: 'Lamp has arrived.' });
  });

  it('does not repeat the toast when it is already delivered', () => {
    const pid = s().addProject({ title: 'P' });
    const oid = s().addOrder({ projectId: pid, name: 'Lamp', status: 'Delivered' })!;
    setOrderStatusWithToast(oid, 'Delivered');
    expect(useToast.getState().toast).toBeNull();
  });
});
