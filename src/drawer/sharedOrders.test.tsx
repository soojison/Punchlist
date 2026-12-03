import {
  act, fireEvent, render, screen, within,
} from '@testing-library/react';
import App from '../App';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';
import { useDrawerStore } from './useDrawerStore';
import { groupOrders } from '../store/selectors';
import { ordersCSV } from '../lib/export';
import { TODAY } from '../test/factories';
import { optionLabels, pickOption } from '../test/combobox';

const s = () => usePunchlistStore.getState();
const data = () => ({
  projects: s().projects, distress: s().distress, orders: s().orders, tasks: s().tasks,
});
const drawer = () => screen.getByRole('dialog', { name: /details/ });

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activeTags: [] });
  useDrawerStore.setState({ item: null, savedAt: 0 });
});

const twoProjects = () => {
  const a = s().addProject({ title: 'Entry', tags: ['entryway'] });
  const b = s().addProject({ title: 'Office', tags: ['office'] });
  const screws = s().addOrder({
    projectId: a, name: 'Screws', store: 'Other', storeName: 'Costco', alsoUsedIn: [b], status: 'Delivered',
  })!;
  const hooks = s().addTask({ projectId: a, title: 'Mount hooks', blockedByOrderIds: [screws] })!;
  const shelf = s().addTask({ projectId: b, title: 'Hang shelf', blockedByOrderIds: [screws] })!;
  return {
    a, b, screws, hooks, shelf,
  };
};

describe('custom store name', () => {
  it('only keeps the typed name when the store is Other', () => {
    const pid = s().addProject({ title: 'P' });
    const x = s().addOrder({ projectId: pid, name: 'X', store: 'Other', storeName: '  Costco ' })!;
    const y = s().addOrder({ projectId: pid, name: 'Y', store: 'IKEA', storeName: 'Costco' })!;
    expect(s().orders.find((o) => o.id === x)!.storeName).toBe('Costco');
    expect(s().orders.find((o) => o.id === y)!.storeName).toBeUndefined();
  });

  it('shows up on the badge, the CSV, and the return task', () => {
    const { screws } = twoProjects();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Orders & Deliveries' }));
    expect(screen.getByText('Costco')).toBeInTheDocument();
    expect(ordersCSV(data()).split('\n')[1]).toMatch(/^Entry; Office,Screws,Costco,Delivered,/);
    s().flagForReturn(screws, TODAY);
    expect(s().tasks.some((t) => t.title === 'Return Screws to Costco')).toBe(true);
  });

  it('asks for the store name in the Add order form when Other is picked', () => {
    const pid = s().addProject({ title: 'P' });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Projects & Dependencies' }));
    fireEvent.click(screen.getByText('Add Order / Item', { selector: 'summary' }));
    expect(screen.queryByLabelText('Store name')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Store'), { target: { value: 'Other' } });
    fireEvent.change(screen.getByLabelText('Item'), { target: { value: 'Drawer pulls' } });
    fireEvent.change(screen.getByLabelText('Store name'), { target: { value: 'Etsy shop' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add order' }));
    expect(s().orders[0]).toMatchObject({ projectId: pid, store: 'Other', storeName: 'Etsy shop' });
  });

  it('edits the store name in the order drawer', () => {
    const pid = s().addProject({ title: 'P' });
    const oid = s().addOrder({ projectId: pid, name: 'X', store: 'Amazon' })!;
    render(<App />);
    act(() => useDrawerStore.getState().open('order', oid));
    expect(within(drawer()).queryByLabelText('Store name')).not.toBeInTheDocument();
    fireEvent.change(within(drawer()).getByLabelText('Store'), { target: { value: 'Other' } });
    const field = within(drawer()).getByLabelText('Store name');
    fireEvent.change(field, { target: { value: 'Habitat ReStore' } });
    fireEvent.blur(field);
    expect(s().orders[0]).toMatchObject({ store: 'Other', storeName: 'Habitat ReStore' });
  });
});

describe('an order used by several projects', () => {
  it('appears in every project it is shared with and in tag filters of each', () => {
    const { screws } = twoProjects();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Projects & Dependencies' }));
    fireEvent.click(within(screen.getByRole('complementary', { name: 'Projects' })).getByRole('button', { name: /Office/ }));
    expect(screen.getByText('Shared from Entry')).toBeInTheDocument();
    expect(groupOrders(data(), ['#office'], TODAY).delivered.map((c) => c.order.id)).toEqual([screws]);
    expect(groupOrders(data(), ['#entryway'], TODAY).delivered.map((c) => c.order.id)).toEqual([screws]);
    expect(groupOrders(data(), ['#kitchen'], TODAY).delivered).toEqual([]);
  });

  it('one delivery unlocks tasks in both projects', () => {
    const { screws } = twoProjects();
    s().setOrderStatus(screws, 'Ordered');
    render(<App />);
    expect(screen.queryByLabelText('Complete Mount hooks')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Complete Hang shelf')).not.toBeInTheDocument();
    act(() => s().setOrderStatus(screws, 'Delivered', TODAY));
    expect(screen.getByLabelText('Complete Mount hooks')).toBeInTheDocument();
    expect(screen.getByLabelText('Complete Hang shelf')).toBeInTheDocument();
  });

  it('shares an order from its drawer and lets another project task wait on it', () => {
    const a = s().addProject({ title: 'Entry' });
    const b = s().addProject({ title: 'Office' });
    const oid = s().addOrder({ projectId: a, name: 'Anchors' })!;
    const shelf = s().addTask({ projectId: b, title: 'Hang shelf' })!;
    render(<App />);
    act(() => useDrawerStore.getState().open('order', oid));
    pickOption('Use in another project', 'Office', drawer());
    expect(s().orders[0].alsoUsedIn).toEqual([b]);
    pickOption('Add task that needs this', /Hang shelf/, drawer());
    expect(s().tasks.find((t) => t.id === shelf)!.blockedByOrderIds).toEqual([oid]);
    expect(within(drawer()).getByRole('button', { name: 'Hang shelf' })).toBeInTheDocument();

    fireEvent.click(within(drawer()).getByRole('button', { name: 'Stop Hang shelf waiting on this' }));
    expect(s().tasks.find((t) => t.id === shelf)!.blockedByOrderIds).toEqual([]);
  });

  it('picking an order from another project in the task drawer shares it automatically', () => {
    const a = s().addProject({ title: 'Entry' });
    const b = s().addProject({ title: 'Office' });
    const oid = s().addOrder({ projectId: a, name: 'Anchors' })!;
    const shelf = s().addTask({ projectId: b, title: 'Hang shelf' })!;
    render(<App />);
    act(() => useDrawerStore.getState().open('task', shelf));
    expect(optionLabels('Add blocker', drawer())).toContain('Order: Anchors (from Entry)');
    pickOption('Add blocker', 'Order: Anchors (from Entry)', drawer());
    expect(s().orders[0].alsoUsedIn).toEqual([b]);
    expect(s().tasks.find((t) => t.id === shelf)!.blockedByOrderIds).toEqual([oid]);
  });

  it('removing a project from an order unlinks that project\'s tasks after confirming', () => {
    const { b, screws, shelf, hooks } = twoProjects();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    act(() => useDrawerStore.getState().open('order', screws));
    fireEvent.click(within(drawer()).getByRole('button', { name: 'Remove from Office' }));
    expect(confirm).toHaveBeenCalledWith('1 task in "Office" will stop waiting on this order.');
    expect(s().orders[0].alsoUsedIn).toEqual([]);
    expect(s().tasks.find((t) => t.id === shelf)!.blockedByOrderIds).toEqual([]);
    expect(s().tasks.find((t) => t.id === hooks)!.blockedByOrderIds).toEqual([screws]);
    expect(b).toBeTruthy();
    confirm.mockRestore();
  });

  it('deleting the home project hands a shared order to the next project instead of deleting it', () => {
    const { a, b, screws, hooks, shelf } = twoProjects();
    s().deleteProject(a);
    const order = s().orders.find((o) => o.id === screws)!;
    expect(order).toMatchObject({ projectId: b, alsoUsedIn: [] });
    expect(s().tasks.some((t) => t.id === hooks)).toBe(false);
    expect(s().tasks.find((t) => t.id === shelf)!.blockedByOrderIds).toEqual([screws]);
  });

  it('deleting a project that only has the order removes it, and warns about shared ones', () => {
    const { b, screws } = twoProjects();
    const solo = s().addOrder({ projectId: b, name: 'Solo' })!;
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    act(() => useDrawerStore.getState().open('project', b));
    fireEvent.click(within(drawer()).getByRole('button', { name: 'Delete' }));
    expect(confirm).toHaveBeenCalledWith('Delete project "Office" along with its 1 task and 1 order? 1 shared order will stay with the other projects.');
    expect(s().orders.some((o) => o.id === solo)).toBe(false);
    expect(s().orders.find((o) => o.id === screws)!.alsoUsedIn).toEqual([]);
    confirm.mockRestore();
  });

  it('ignores unknown or duplicate project ids when creating an order', () => {
    const a = s().addProject({ title: 'A' });
    const id = s().addOrder({ projectId: a, name: 'X', alsoUsedIn: [a, 'nope'] })!;
    expect(s().orders.find((o) => o.id === id)!.alsoUsedIn).toEqual([]);
  });

  it('replacement for a shared returned order rewires tasks in both projects', () => {
    const { screws, hooks, shelf } = twoProjects();
    s().flagForReturn(screws, TODAY);
    const rep = s().orderReplacement(screws)!;
    expect(s().tasks.find((t) => t.id === hooks)!.blockedByOrderIds).toEqual([rep]);
    expect(s().tasks.find((t) => t.id === shelf)!.blockedByOrderIds).toEqual([rep]);
    expect(s().orders.find((o) => o.id === rep)).toMatchObject({ storeName: 'Costco', status: 'Needed' });
  });
});
