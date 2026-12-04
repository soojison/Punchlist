import { act, fireEvent, render, screen } from '@testing-library/react';
import App from '../App';
import { todayISO } from '../lib/date';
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
