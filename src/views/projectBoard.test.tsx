import {
  act, fireEvent, render, screen, within,
} from '@testing-library/react';
import App from '../App';
import { useToast } from '../components/toast';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';

const s = () => usePunchlistStore.getState();

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activity: [], activeTags: [] });
  useToast.setState({ toast: null });
});

const open = () => {
  const pid = s().addProject({ title: 'Seal window' });
  const sealant = s().addOrder({ projectId: pid, name: 'Sealant', status: 'Ordered' })!;
  s().updateOrder(sealant, { expectedDeliveryDate: '2026-12-10' });
  const a = s().addTask({ projectId: pid, title: 'Buy tape' })!;
  s().addTask({ projectId: pid, title: 'Apply sealant', blockedByOrderIds: [sealant], blockedByTaskIds: [a] });
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Projects & Dependencies' }));
  return { pid, sealant, a };
};

describe('project board (prototype look)', () => {
  it('shows each part with its status and ETA, and moves it along with the same stepper as the Orders page', () => {
    const { sealant } = open();
    expect(screen.getByText('Ordered · ETA 2026-12-10')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Deliver' })).not.toBeInTheDocument();
    const stepper = within(screen.getByRole('group', { name: 'Status of Sealant' }));
    expect(stepper.getByRole('button', { name: 'Ordered' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(stepper.getByRole('button', { name: 'Shipped' }));
    expect(s().orders.find((o) => o.id === sealant)!.status).toBe('Shipped');
    fireEvent.click(stepper.getByRole('button', { name: 'Delivered' }));
    expect(s().orders.find((o) => o.id === sealant)!.status).toBe('Delivered');
    expect(stepper.getByRole('button', { name: 'Delivered' })).toHaveAttribute('aria-pressed', 'true');
    // The step still waits on Buy tape, so the delivery unlocks nothing yet.
    expect(screen.getByRole('status')).toHaveTextContent('Marked as Delivered');
  });

  it('does not open the drawer when a stepper button is used, and hides it for returned items', () => {
    const { sealant } = open();
    fireEvent.click(within(screen.getByRole('group', { name: 'Status of Sealant' })).getByRole('button', { name: 'Needed' }));
    expect(screen.queryByRole('dialog', { name: /details/ })).not.toBeInTheDocument();
    act(() => s().setOrderStatus(sealant, 'Returned'));
    expect(screen.queryByRole('group', { name: 'Status of Sealant' })).not.toBeInTheDocument();
  });

  it('labels each step Ready, Blocked or Done and lists what it requires', () => {
    const { a } = open();
    const rows = screen.getAllByRole('listitem').filter((li) => li.getAttribute('draggable') === 'true');
    const buy = rows.find((li) => within(li).queryByText('Buy tape'))!;
    const apply = rows.find((li) => within(li).queryByText('Apply sealant'))!;
    expect(within(buy).getByText('Ready')).toBeInTheDocument();
    expect(within(apply).getByText('Blocked')).toBeInTheDocument();
    expect(within(apply).getByText('Blocked')).toHaveClass('bg-red-100', 'text-red-800');
    expect(within(buy).getByText('Ready')).not.toHaveClass('bg-red-100');
    expect(within(apply).getByText('Requires:')).toBeInTheDocument();
    expect(within(buy).queryByText('Requires:')).not.toBeInTheDocument();
    fireEvent.click(within(buy).getByLabelText('Complete Buy tape'));
    expect(within(buy).getByText('Done')).toBeInTheDocument();
    expect(s().tasks.find((t) => t.id === a)!.completed).toBe(true);
  });

  it('says so when a project has no parts or steps', () => {
    s().addProject({ title: 'Empty' });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Projects & Dependencies' }));
    expect(screen.getByText('No physical parts required.')).toBeInTheDocument();
    expect(screen.getByText('No tasks yet.')).toBeInTheDocument();
  });
});

describe('header', () => {
  it('has no tagline chip next to the app name', () => {
    render(<App />);
    expect(screen.queryByText('Home Projects & Orders')).not.toBeInTheDocument();
    expect(screen.getByText('Punchlist')).toBeInTheDocument();
  });
});

describe('used parts', () => {
  it('sinks a delivered part whose steps are all done to the bottom, marked Used', () => {
    const pid = s().addProject({ title: 'Hang art' });
    const used = s().addOrder({ projectId: pid, name: 'Hooks', status: 'Delivered' })!;
    const waiting = s().addOrder({ projectId: pid, name: 'Frame', status: 'Ordered' })!;
    const spare = s().addOrder({ projectId: pid, name: 'Spare nails', status: 'Delivered' })!;
    const t = s().addTask({ projectId: pid, title: 'Mount hooks', blockedByOrderIds: [used] })!;
    s().addTask({ projectId: pid, title: 'Hang frame', blockedByOrderIds: [waiting] });
    act(() => s().toggleTask(t));
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Projects & Dependencies' }));
    const names = screen.getAllByRole('button', { name: /^(Hooks|Frame|Spare nails)$/ }).map((b) => b.textContent);
    expect(names).toEqual(['Frame', 'Spare nails', 'Hooks']);
    expect(screen.getAllByText('Used')).toHaveLength(1);
    expect(spare).toBeTruthy();
  });
});

describe('collapsible parts', () => {
  const setup = () => {
    const pid = s().addProject({ title: 'Hang art' });
    s().addOrder({ projectId: pid, name: 'Hooks', status: 'Delivered' });
    s().addOrder({ projectId: pid, name: 'Frame', status: 'Ordered' });
    s().addTask({ projectId: pid, title: 'Mount hooks' });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Projects & Dependencies' }));
  };

  it('folds the parts list away, keeps the tasks, and remembers the choice', () => {
    setup();
    const toggle = screen.getByRole('button', { name: /Stuff Ordered & Parts/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Hooks' })).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Hooks' })).not.toBeInTheDocument();
    expect(screen.queryByText('Add Order / Item')).not.toBeInTheDocument();
    expect(screen.getByText('1/2 delivered')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mount hooks' })).toBeInTheDocument();
    expect(Object.values(JSON.parse(localStorage.getItem('punchlist:partsOpen') ?? '{}'))).toEqual([false]);
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Hooks' })).toBeInTheDocument();
  });

  it('starts folded on a phone-sized screen unless the person opened it', () => {
    const original = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    try {
      setup();
      const toggle = screen.getByRole('button', { name: /Stuff Ordered & Parts/ });
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(toggle);
      expect(screen.getByRole('button', { name: 'Hooks' })).toBeInTheDocument();
    } finally {
      window.matchMedia = original;
    }
  });
});
