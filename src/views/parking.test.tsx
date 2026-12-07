import { act, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { isParked } from '../domain/engine/parking';
import { useDrawerStore } from '../drawer/useDrawerStore';
import { todayISO } from '../lib/date';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';

const s = () => usePunchlistStore.getState();

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activity: [], activeTags: [] });
  useDrawerStore.setState({ item: null, history: [], focusTaskId: null, projectPageRequest: null, savedAt: 0 });
});

const seed = () => {
  const pid = s().addProject({ title: 'Attic' });
  const cam = s().addTask({ projectId: pid, title: 'Install security camera', priority: 'High' })!;
  s().addTask({ projectId: pid, title: 'Patch drywall' });
  return { cam };
};

describe('isParked', () => {
  const today = '2026-12-10';
  it('is parked until unparked, or until the return date arrives', () => {
    expect(isParked({ parked: true, completed: false }, today)).toBe(true);
    expect(isParked({ parked: false, completed: false }, today)).toBe(false);
    expect(isParked({ parked: true, parkedUntil: '2026-12-11', completed: false }, today)).toBe(true);
    expect(isParked({ parked: true, parkedUntil: '2026-12-10', completed: false }, today)).toBe(false);
    expect(isParked({ parked: true, completed: true }, today)).toBe(false);
  });
});

describe('parking a task', () => {
  it('moves it from the queue to a Parked list with its note, and Unpark brings it back', () => {
    const { cam } = seed();
    render(<App />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Park' })[0]);
    // Parking opens the task so the condition can be written down.
    const dlg = screen.getByRole('dialog', { name: 'Task details' });
    fireEvent.change(within(dlg).getByLabelText('Unpark when'), { target: { value: 'when it is warmer' } });
    fireEvent.blur(within(dlg).getByLabelText('Unpark when'));
    expect(s().tasks.find((t) => t.id === cam)!.parked).toBe(true);
    act(() => useDrawerStore.getState().close());
    expect(screen.queryByLabelText('Complete Install security camera')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Complete Patch drywall')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Parked tasks' });
    expect(within(list).getByText('Install security camera')).toBeInTheDocument();
    expect(s().tasks.find((t) => t.id === cam)!.parkedNote).toBe('when it is warmer');
    fireEvent.click(within(list).getByRole('button', { name: 'Unpark Install security camera' }));
    expect(screen.getByLabelText('Complete Install security camera')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Parked tasks' })).not.toBeInTheDocument();
  });

  it('a past return date brings the task back by itself', () => {
    const { cam } = seed();
    act(() => s().updateTask(cam, { parked: true, parkedUntil: '2000-01-01' }));
    render(<App />);
    expect(screen.getByLabelText('Complete Install security camera')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Parked tasks' })).not.toBeInTheDocument();
  });

  it('starting work or finishing the task unparks it', () => {
    const { cam } = seed();
    act(() => s().updateTask(cam, { parked: true, parkedNote: 'warm day', parkedUntil: '2999-01-01' }));
    act(() => s().updateTask(cam, { inProgress: true }));
    expect(s().tasks.find((t) => t.id === cam)).toMatchObject({ parked: false, parkedNote: '', parkedUntil: null, inProgress: true });
    act(() => s().updateTask(cam, { parked: true }));
    expect(s().tasks.find((t) => t.id === cam)!.inProgress).toBe(false);
    act(() => s().toggleTask(cam));
    expect(s().tasks.find((t) => t.id === cam)!.parked).toBe(false);
  });

  it('keeps parked tasks out of the header ready count and shows a Parked badge on the project', () => {
    const { cam } = seed();
    act(() => s().updateTask(cam, { parked: true, parkedUntil: `${Number(todayISO().slice(0, 4)) + 1}-01-01` }));
    render(<App />);
    expect(screen.getByRole('button', { name: 'Action Queue' })).toHaveTextContent('1');
    fireEvent.click(screen.getByRole('button', { name: 'Projects & Dependencies' }));
    expect(screen.getByText('Parked', { selector: 'span' })).toBeInTheDocument();
  });
});
