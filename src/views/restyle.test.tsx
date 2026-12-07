import {
  act, fireEvent, render, screen, within,
} from '@testing-library/react';
import App from '../App';
import { useToast } from '../components/toast';
import { useDrawerStore } from '../drawer/useDrawerStore';
import { addDays, todayISO } from '../lib/date';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';

const s = () => usePunchlistStore.getState();
const tab = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const completeLabels = () => screen.getAllByLabelText(/^Complete /).map((el) => el.getAttribute('aria-label'));

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activity: [], activeTags: [] });
  useDrawerStore.setState({ item: null, savedAt: 0 });
  useToast.setState({ toast: null });
});

describe('queue controls', () => {
  it('hides blocked tasks until Show blocked is ticked, then greys them with a lock', () => {
    const pid = s().addProject({ title: 'Entry' });
    const oid = s().addOrder({ projectId: pid, name: 'Anchors', status: 'Ordered' })!;
    s().addTask({ projectId: pid, title: 'Patch' });
    s().addTask({ projectId: pid, title: 'Mount', blockedByOrderIds: [oid] });
    render(<App />);
    expect(screen.getByText(/1 future task automatically hidden/)).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Blocked: Mount' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Show Blocked (1)'));
    expect(screen.getByRole('img', { name: 'Blocked: Mount' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Complete Mount')).not.toBeInTheDocument();
    expect(completeLabels()).toEqual(['Complete Patch']);
  });

  it('offers Inspect blocked tasks when only blocked tasks remain', () => {
    const pid = s().addProject({ title: 'Entry' });
    const oid = s().addOrder({ projectId: pid, name: 'Anchors', status: 'Ordered' })!;
    s().addTask({ projectId: pid, title: 'Mount', blockedByOrderIds: [oid] });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Inspect Blocked Tasks' }));
    expect(screen.getByRole('img', { name: 'Blocked: Mount' })).toBeInTheDocument();
  });

  it('re-ranks with the Rank by selector', () => {
    const pid = s().addProject({ title: 'Entry' });
    s().addTask({ projectId: pid, title: 'Big job', effort: 'L', priority: 'Critical' });
    s().addTask({ projectId: pid, title: 'Tiny job', effort: 'XS', priority: 'Low' });
    render(<App />);
    expect(completeLabels()[0]).toBe('Complete Big job');
    fireEvent.change(screen.getByLabelText('Rank by'), { target: { value: 'quick' } });
    expect(completeLabels()[0]).toBe('Complete Tiny job');
  });

  it('toggles the tag filter from a tag on a task card', () => {
    const pid = s().addProject({ title: 'Entry' });
    s().addTask({ projectId: pid, title: 'Wire it', tags: ['electrical'] });
    s().addTask({ projectId: pid, title: 'Paint it', tags: ['paint'] });
    render(<App />);
    const card = screen.getByText('Wire it').closest('li') as HTMLElement;
    fireEvent.click(within(card).getByRole('button', { name: '#electrical' }));
    expect(s().activeTags).toEqual(['#electrical']);
    expect(screen.queryByLabelText('Complete Paint it')).not.toBeInTheDocument();
  });
});

describe('orders view', () => {
  const seed = () => {
    const pid = s().addProject({ title: 'Entry' });
    const ordered = s().addOrder({ projectId: pid, name: 'Anchors', status: 'Ordered' })!;
    const sitting = s().addOrder({ projectId: pid, name: 'Lamp', status: 'Delivered' })!;
    s().updateOrder(sitting, { deliveredDate: addDays(todayISO(), -2) });
    s().addTask({ projectId: pid, title: 'Mount hooks', blockedByOrderIds: [ordered] });
    s().addTask({ projectId: pid, title: 'Hang lamp', blockedByOrderIds: [sitting] });
    return { pid, ordered, sitting };
  };

  it('moves an order along with the stepper and toasts what a delivery unlocks', () => {
    const { ordered } = seed();
    render(<App />);
    tab('Orders & Deliveries');
    const group = screen.getByRole('group', { name: 'Status of Anchors' });
    fireEvent.click(within(group).getByRole('button', { name: 'Shipped' }));
    expect(s().orders.find((o) => o.id === ordered)!.status).toBe('Shipped');
    fireEvent.click(within(group).getByRole('button', { name: 'Delivered' }));
    expect(s().orders.find((o) => o.id === ordered)!.status).toBe('Delivered');
    expect(screen.getByRole('status')).toHaveTextContent('Package Delivered · 1 Task Unlocked!');
  });

  it('Mark Delivered is a one-click shortcut and disappears once delivered', () => {
    seed();
    render(<App />);
    tab('Orders & Deliveries');
    fireEvent.click(screen.getByRole('button', { name: 'Mark Delivered' }));
    expect(screen.queryByRole('button', { name: 'Mark Delivered' })).not.toBeInTheDocument();
  });

  it('filters with the pills and shows counts', () => {
    seed();
    render(<App />);
    tab('Orders & Deliveries');
    const pills = within(screen.getByRole('group', { name: 'Filter orders' }));
    expect(pills.getByRole('button', { name: 'All Items (2)' })).toBeInTheDocument();
    fireEvent.click(pills.getByRole('button', { name: 'Delivered & Sitting Around (1)' }));
    expect(screen.getByText('Lamp')).toBeInTheDocument();
    expect(screen.queryByText('Anchors')).not.toBeInTheDocument();
    fireEvent.click(pills.getByRole('button', { name: 'On the Way / Needed (1)' }));
    expect(screen.getByText('Anchors')).toBeInTheDocument();
    expect(screen.queryByText('Lamp')).not.toBeInTheDocument();
  });

  it('shows the waiting list and finishes a task from a delivered card', () => {
    seed();
    render(<App />);
    tab('Orders & Deliveries');
    expect(screen.getByText('Waiting on This Delivery:')).toBeInTheDocument();
    expect(screen.getByText('Delivered & Ready — Start These Next:')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mark done: Hang lamp' }));
    expect(s().tasks.find((t) => t.title === 'Hang lamp')!.completed).toBe(true);
  });

  it('opens Quick add on the order tab from Add order', () => {
    render(<App />);
    tab('Orders & Deliveries');
    fireEvent.click(screen.getByRole('button', { name: 'Add Order / Item' }));
    expect(screen.getByRole('tab', { name: 'Order / Item' })).toHaveAttribute('aria-selected', 'true');
  });
});

describe('sitting banner', () => {
  it('lists delivered boxes with unstarted tasks and jumps to the sitting filter', () => {
    const pid = s().addProject({ title: 'Entry' });
    const oid = s().addOrder({ projectId: pid, name: 'Lamp', status: 'Delivered' })!;
    s().updateOrder(oid, { deliveredDate: todayISO() });
    s().addTask({ projectId: pid, title: 'Hang lamp', blockedByOrderIds: [oid] });
    render(<App />);
    const banner = screen.getByRole('region', { name: 'Boxes sitting around' });
    expect(within(banner).queryByText('Arrived today')).not.toBeInTheDocument();
    expect(within(banner).getByText(/1 delivered item still unstarted/)).toBeInTheDocument();
    fireEvent.click(within(banner).getByRole('button', { name: 'View Sitting Boxes →' }));
    expect(screen.getByRole('heading', { name: 'Stuff I Ordered & Incoming Deliveries' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Delivered & Sitting Around/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('is absent when nothing is sitting', () => {
    render(<App />);
    expect(screen.queryByRole('region', { name: 'Boxes sitting around' })).not.toBeInTheDocument();
  });
});

describe('header', () => {
  it('shows live counts in the subtitle and tab badges without changing tab names', () => {
    const pid = s().addProject({ title: 'Entry' });
    const oid = s().addOrder({ projectId: pid, name: 'Lamp', status: 'Delivered' })!;
    s().updateOrder(oid, { deliveredDate: todayISO() });
    s().addOrder({ projectId: pid, name: 'Anchors', status: 'Shipped' });
    s().addTask({ projectId: pid, title: 'Hang lamp', blockedByOrderIds: [oid] });
    s().addDistress({ title: 'Draft', distressLevel: 2 });
    render(<App />);
    expect(screen.getByText(/1 ready action · 1 on the way · 1 box sitting around/)).toBeInTheDocument();
    const nav = within(screen.getByRole('navigation', { name: 'Views' }));
    ['Action Queue', 'Orders & Deliveries', 'Distress & Friction Log', 'Projects & Dependencies', 'Activity'].forEach((n) => {
      expect(nav.getByRole('button', { name: n })).toBeInTheDocument();
    });
    expect(nav.getByRole('button', { name: 'Action Queue' })).toHaveAttribute('aria-current', 'page');
    expect(nav.getByRole('button', { name: 'Distress & Friction Log' })).toHaveTextContent('1');
  });

  it('has no Log Friction button; Quick Add still offers the Friction Log tab', () => {
    render(<App />);
    expect(screen.queryByRole('button', { name: /Log Friction/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Quick Add/ }));
    expect(screen.getByRole('tab', { name: 'Friction Log' })).toBeInTheDocument();
  });
});

describe('project header', () => {
  const seed = () => {
    const did = s().addDistress({ title: 'Cold draft', distressLevel: 3 });
    const pid = s().addProject({ title: 'Seal window' });
    s().updateProject(pid, { sourceDistressId: did });
    const a = s().addTask({ projectId: pid, title: 'Buy sealant' })!;
    s().addTask({ projectId: pid, title: 'Apply sealant' });
    return { pid, did, a };
  };

  it('shows progress, the distress it solves, and how it resolves', () => {
    const { a, did } = seed();
    act(() => s().toggleTask(a));
    render(<App />);
    tab('Projects & Dependencies');
    expect(screen.getByText('1/2 steps (50%)')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Project progress' })).toHaveAttribute('aria-valuenow', '50');
    expect(screen.getByText('Solving: Driving Me Crazy')).toBeInTheDocument();
    act(() => s().updateDistress(did, { status: 'Resolved' }));
    expect(screen.getByText('Distress resolved!')).toBeInTheDocument();
  });

  it('shows 0% for a project with no tasks', () => {
    s().addProject({ title: 'Empty' });
    render(<App />);
    tab('Projects & Dependencies');
    expect(screen.getByText('0/0 steps (0%)')).toBeInTheDocument();
  });

  it('+ Step and + Part open Quick add already pointed at the project', () => {
    seed();
    render(<App />);
    tab('Projects & Dependencies');
    fireEvent.click(screen.getByRole('button', { name: '+ Step' }));
    const dialog = screen.getByRole('dialog', { name: 'Quick Add' });
    expect(within(dialog).getByRole('tab', { name: 'Task' })).toHaveAttribute('aria-selected', 'true');
    expect(within(dialog).queryByRole('combobox', { name: 'Project' })).not.toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Task'), { target: { value: 'Caulk gaps' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Add|Save|Create/ }));
    expect(s().tasks.find((t) => t.title === 'Caulk gaps')!.projectId).toBe(s().projects[0].id);

    fireEvent.click(screen.getByRole('button', { name: '+ Part' }));
    expect(screen.getByRole('tab', { name: 'Order / Item' })).toHaveAttribute('aria-selected', 'true');
  });

  it('completing the last step from the project celebrates', () => {
    const { pid } = seed();
    s().tasks.filter((t) => t.projectId === pid).slice(0, 1).forEach((t) => act(() => s().toggleTask(t.id)));
    render(<App />);
    tab('Projects & Dependencies');
    fireEvent.click(screen.getByLabelText('Complete Apply sealant'));
    expect(useToast.getState().toast?.kind).toBe('celebrate');
  });
});
