import { act, fireEvent, render, screen } from '@testing-library/react';
import App from '../App';
import { addDays, todayISO } from '../lib/date';
import { groupOrders } from '../store/selectors';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';

const s = () => usePunchlistStore.getState();

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activity: [], activeTags: [] });
});

const seed = () => {
  const pid = s().addProject({ title: 'Entry' });
  const oid = s().addOrder({ projectId: pid, name: 'Lamp', status: 'Delivered' })!;
  s().updateOrder(oid, { deliveredDate: todayISO() });
  const tid = s().addTask({ projectId: pid, title: 'Hang lamp', blockedByOrderIds: [oid] })!;
  return { oid, tid };
};

describe('task in progress', () => {
  it('takes a box out of the sitting pile while its task is underway, and brings it back on pause', () => {
    const { tid } = seed();
    render(<App />);
    expect(screen.getByRole('region', { name: 'Boxes sitting around' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start working' }));
    expect(s().tasks.find((t) => t.id === tid)!.inProgress).toBe(true);
    expect(screen.queryByRole('region', { name: 'Boxes sitting around' })).not.toBeInTheDocument();
    expect(screen.getByText('In progress')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(screen.getByRole('region', { name: 'Boxes sitting around' })).toBeInTheDocument();
  });

  it('stamps the start day, labels the box "In progress Nd", and clears the stamp on pause', () => {
    const { oid, tid } = seed();
    act(() => s().updateTask(tid, { inProgress: true }));
    expect(s().tasks.find((t) => t.id === tid)!.inProgressSince).toBe(todayISO());
    act(() => s().updateTask(tid, { inProgressSince: addDays(todayISO(), -3) }));
    const card = groupOrders(s(), [], todayISO()).delivered.find((c) => c.order.id === oid)!;
    expect(card.inProgressDays).toBe(3);
    expect(card.daysSitting).toBeNull();
    act(() => s().updateTask(tid, { inProgress: false }));
    expect(s().tasks.find((t) => t.id === tid)!.inProgressSince).toBeUndefined();
    expect(groupOrders(s(), [], todayISO()).delivered[0].inProgressDays).toBeNull();
  });

  it('keeps the first start day through pause, restart and completion', () => {
    const { tid } = seed();
    act(() => s().updateTask(tid, { inProgress: true }));
    const first = addDays(todayISO(), -5);
    act(() => s().updateTask(tid, { startedAt: first }));
    act(() => s().updateTask(tid, { inProgress: false }));
    act(() => s().updateTask(tid, { inProgress: true }));
    expect(s().tasks.find((t) => t.id === tid)!.startedAt).toBe(first);
    act(() => s().toggleTask(tid));
    expect(s().tasks.find((t) => t.id === tid)!.startedAt).toBe(first);
  });

  it('clears the flag when the task is completed and reopened', () => {
    const { tid } = seed();
    act(() => s().updateTask(tid, { inProgress: true }));
    act(() => s().toggleTask(tid));
    expect(s().tasks.find((t) => t.id === tid)!.inProgress).toBe(false);
  });

  it('only offers Start working on tasks that are ready', () => {
    const pid = s().addProject({ title: 'P' });
    const a = s().addTask({ projectId: pid, title: 'First' })!;
    const b = s().addTask({ projectId: pid, title: 'Second', blockedByTaskIds: [a] })!;
    render(<App />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Start working' })[0]);
    expect(s().tasks.find((t) => t.id === a)!.inProgress).toBe(true);
    expect(s().tasks.find((t) => t.id === b)!.inProgress).toBeFalsy();
    fireEvent.click(screen.getByLabelText('Show Blocked (1)'));
    expect(screen.queryAllByRole('button', { name: 'Start working' })).toHaveLength(0);
  });
});
