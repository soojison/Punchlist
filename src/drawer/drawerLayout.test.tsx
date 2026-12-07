import { act, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { useDrawerStore } from '../drawer/useDrawerStore';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';

const s = () => usePunchlistStore.getState();

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activity: [], activeTags: [] });
  useDrawerStore.setState({ item: null, focusTaskId: null, savedAt: 0 });
});

describe('detail drawer layout', () => {
  it('has a back button and project name on top, the actions in a footer, and no close X', () => {
    const pid = s().addProject({ title: 'Attic' });
    const tid = s().addTask({ projectId: pid, title: 'Seal vents' })!;
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Seal vents' }));
    const dlg = screen.getByRole('dialog', { name: 'Task details' });
    const header = within(dlg).getByRole('banner');
    expect(within(header).getByRole('button', { name: 'Back' })).toBeInTheDocument();
    expect(within(header).getByRole('button', { name: 'Attic' })).toBeInTheDocument();
    expect(within(header).queryByRole('button', { name: 'Mark Done' })).not.toBeInTheDocument();
    const footer = within(dlg).getByRole('contentinfo');
    ['Focus', 'Start working', 'Mark Done', 'Delete'].forEach((name) => {
      expect(within(footer).getByRole('button', { name })).toBeInTheDocument();
    });
    expect(within(dlg).queryByRole('button', { name: /^Close/ })).not.toBeInTheDocument();
    fireEvent.click(within(header).getByRole('button', { name: 'Back' }));
    expect(screen.queryByRole('dialog', { name: 'Task details' })).not.toBeInTheDocument();
    expect(tid).toBeTruthy();
  });

  it('puts the actions in the footer for orders, projects and friction entries too', () => {
    const pid = s().addProject({ title: 'Bath' });
    const oid = s().addOrder({ projectId: pid, name: 'Shelf' })!;
    const did = s().addDistress({ title: 'Draft', distressLevel: 2 })!;
    render(<App />);
    [['order', oid, 'Order details'], ['project', pid, 'Project details'], ['distress', did, 'Distress details']].forEach(([kind, id, label]) => {
      act(() => useDrawerStore.getState().open(kind as 'order', id));
      const dlg = screen.getByRole('dialog', { name: label });
      expect(within(within(dlg).getByRole('contentinfo')).getByRole('button', { name: 'Delete' })).toBeInTheDocument();
      expect(within(within(dlg).getByRole('banner')).getByRole('button', { name: 'Back' })).toBeInTheDocument();
    });
  });
});
