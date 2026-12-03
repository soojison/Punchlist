import {
  fireEvent, render, screen, within,
} from '@testing-library/react';
import App from './App';
import { emptyData, usePunchlistStore } from './store/usePunchlistStore';
import { todayISO, addDays } from './lib/date';

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activeTags: [] });
});

const seed = () => {
  const s = usePunchlistStore.getState();
  const pid = s.addProject({ title: 'Entry', tags: ['entryway'] });
  const oid = s.addOrder({ projectId: pid, name: 'Anchors', status: 'Delivered' })!;
  s.updateOrder(oid, { deliveredDate: addDays(todayISO(), -5) });
  const patch = s.addTask({ projectId: pid, title: 'Patch drywall', priority: 'High' })!;
  s.addTask({ projectId: pid, title: 'Mount hooks', blockedByTaskIds: [patch], blockedByOrderIds: [oid] });
};

describe('App', () => {
  it('shows only ready tasks and unlocks dependents on completion', () => {
    seed();
    render(<App />);
    expect(screen.getByText('Patch drywall')).toBeInTheDocument();
    expect(screen.queryByLabelText('Complete Mount hooks')).not.toBeInTheDocument();
    expect(screen.getByText(/Unblocks 1 next step/)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Complete Patch drywall'));
    expect(screen.getByRole('status')).toHaveTextContent('Unlocked 1 downstream task!');
    expect(screen.getByRole('status')).toHaveTextContent('Ready now: Mount hooks');
    expect(screen.getByLabelText('Complete Mount hooks')).toBeInTheDocument();
  });

  it('shows the sitting alert with a jump button', () => {
    seed();
    render(<App />);
    const alerts = screen.getByRole('region', { name: 'Boxes sitting around' });
    expect(within(alerts).getByText(/1 delivered item still unstarted/)).toBeInTheDocument();
    expect(within(alerts).getByRole('button', { name: 'View Sitting Boxes →' })).toBeInTheDocument();
    expect(within(alerts).queryByText(/Start: Mount hooks/)).not.toBeInTheDocument();
  });

  it('filters by tag', () => {
    seed();
    const s = usePunchlistStore.getState();
    const p2 = s.addProject({ title: 'Office', tags: ['office'] });
    s.addTask({ projectId: p2, title: 'Cable tray' });
    render(<App />);
    fireEvent.click(within(screen.getByRole('group', { name: 'Filter by tag' })).getByRole('button', { name: '#office' }));
    expect(screen.getByText('Cable tray')).toBeInTheDocument();
    expect(screen.queryByText('Patch drywall')).not.toBeInTheDocument();
  });

  it('opens quick add with Ctrl+K and adds a distress entry', () => {
    render(<App />);
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    const dialog = screen.getByRole('dialog', { name: 'Quick Add' });
    fireEvent.change(within(dialog).getByPlaceholderText(/Cold draft/), { target: { value: 'Squeaky door' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save Friction Log' }));
    expect(usePunchlistStore.getState().distress[0].title).toBe('Squeaky door');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('toggles quick add closed with the same hotkey and on Escape', () => {
    render(<App />);
    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('flag for return re-blocks the queue and spawns a return task', () => {
    seed();
    const s = usePunchlistStore.getState();
    s.toggleTask(s.tasks[0].id);
    render(<App />);
    expect(screen.getByLabelText('Complete Mount hooks')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Orders & Deliveries' }));
    fireEvent.click(screen.getByRole('button', { name: 'Flag for Return' }));
    fireEvent.click(screen.getByRole('button', { name: 'Action Queue' }));
    expect(screen.queryByLabelText('Complete Mount hooks')).not.toBeInTheDocument();
    expect(screen.getByText('Return Anchors to Other')).toBeInTheDocument();
  });

  it('turns a distress entry into a project via the wizard', () => {
    usePunchlistStore.getState().addDistress({ title: 'Drafty window', distressLevel: 3 });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Distress & Friction Log' }));
    fireEvent.click(screen.getByRole('button', { name: 'Turn into Project Plan' }));
    const dialog = screen.getByRole('dialog', { name: 'Turn into Project Plan' });
    fireEvent.change(within(dialog).getByLabelText('Task 1 title'), { target: { value: 'Buy sealant' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create project' }));
    const { projects, tasks, distress } = usePunchlistStore.getState();
    expect(projects[0].sourceDistressId).toBe(distress[0].id);
    expect(tasks[0].title).toBe('Buy sealant');
    expect(screen.getByRole('heading', { name: 'Projects & Critical Path Dependencies' })).toBeInTheDocument();
  });
});
