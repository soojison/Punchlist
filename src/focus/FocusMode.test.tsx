import { fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { useDrawerStore } from '../drawer/useDrawerStore';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';

const s = () => usePunchlistStore.getState();

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activity: [], activeTags: [] });
  useDrawerStore.setState({ item: null, focusTaskId: null, savedAt: 0 });
});

const seed = () => {
  const pid = s().addProject({ title: 'Attic' });
  const oid = s().addOrder({ projectId: pid, name: 'Baffles', status: 'Delivered' })!;
  const tid = s().addTask({ projectId: pid, title: 'Install baffles in the attic eaves', blockedByOrderIds: [oid] })!;
  s().updateTask(tid, {
    subtasks: [
      { id: 'a', text: 'Measure the rafter bay width and write it on the board before cutting anything', done: false },
      { id: 'b', text: 'Staple baffle', done: false },
    ],
    notes: '- [ ] wear a mask',
    referenceLinks: [{ label: 'Install guide', url: 'https://example.com/guide' }],
  });
  return tid;
};

describe('focus mode', () => {
  it('opens full screen from the queue, marks the task in progress, and shows the checklist', () => {
    const tid = seed();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Focus' }));
    const dlg = screen.getByRole('dialog', { name: 'Focus mode' });
    expect(s().tasks.find((t) => t.id === tid)!.inProgress).toBe(true);
    expect(within(dlg).getByRole('heading', { name: 'Install baffles in the attic eaves' })).toBeInTheDocument();
    expect(within(dlg).getByText('0 of 2 done')).toBeInTheDocument();
    expect(within(dlg).getByText('Baffles')).toBeInTheDocument();
    expect(within(dlg).getByRole('link', { name: /Install guide/ })).toHaveAttribute('href', 'https://example.com/guide');
  });

  it('ticks checklist rows and notes checkboxes with one tap', () => {
    const tid = seed();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Focus' }));
    const dlg = screen.getByRole('dialog', { name: 'Focus mode' });
    fireEvent.click(within(dlg).getByRole('checkbox', { name: /Measure the rafter bay/ }));
    expect(within(dlg).getByText('1 of 2 done')).toBeInTheDocument();
    expect(s().tasks.find((t) => t.id === tid)!.subtasks![0].done).toBe(true);
    fireEvent.click(within(dlg).getByLabelText('Notes checklist item 1'));
    expect(s().tasks.find((t) => t.id === tid)!.notes).toBe('- [x] wear a mask');
  });

  it('pauses, marks done and exits', () => {
    const tid = seed();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Focus' }));
    const dlg = screen.getByRole('dialog', { name: 'Focus mode' });
    fireEvent.click(within(dlg).getByRole('button', { name: 'Pause' }));
    expect(s().tasks.find((t) => t.id === tid)!.inProgress).toBe(false);
    fireEvent.click(within(dlg).getByRole('button', { name: 'Mark done' }));
    expect(s().tasks.find((t) => t.id === tid)!.completed).toBe(true);
    expect(screen.queryByRole('dialog', { name: 'Focus mode' })).not.toBeInTheDocument();
  });

  it('exits with the Exit button and launches from the task drawer', () => {
    const tid = seed();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Install baffles in the attic eaves' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Task details' })).getByRole('button', { name: 'Focus' }));
    expect(screen.queryByRole('dialog', { name: 'Task details' })).not.toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Focus mode' })).getByRole('button', { name: 'Exit' }));
    expect(screen.queryByRole('dialog', { name: 'Focus mode' })).not.toBeInTheDocument();
    expect(tid).toBeTruthy();
  });
});
