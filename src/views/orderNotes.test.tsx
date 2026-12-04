import { fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';

const s = () => usePunchlistStore.getState();

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activity: [], activeTags: [] });
});

describe('order notes', () => {
  it('saves notes from the Add order form', () => {
    const pid = s().addProject({ title: 'Bath' });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Projects & Dependencies' }));
    fireEvent.click(screen.getByText('Add Order / Item'));
    fireEvent.change(screen.getByLabelText('Item'), { target: { value: 'Towel bar' } });
    fireEvent.change(screen.getByLabelText('Notes (optional)'), { target: { value: '  24 inch, matte black  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add order' }));
    const order = s().orders.find((o) => o.name === 'Towel bar')!;
    expect(order.projectId).toBe(pid);
    expect(order.notes).toBe('24 inch, matte black');
    expect(screen.getByTestId('order-note')).toHaveTextContent('24 inch, matte black');
  });

  it('leaves notes unset when blank and shows them on the Orders page', () => {
    const pid = s().addProject({ title: 'Bath' });
    const blank = s().addOrder({ projectId: pid, name: 'Caulk', notes: '   ' })!;
    s().addOrder({ projectId: pid, name: 'Shelf', notes: 'Check stud spacing' });
    expect(s().orders.find((o) => o.id === blank)!.notes).toBeUndefined();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Orders & Deliveries' }));
    expect(within(screen.getByRole('main')).getAllByTestId('order-note')).toHaveLength(1);
    expect(screen.getByText('Check stud spacing')).toBeInTheDocument();
  });
});
