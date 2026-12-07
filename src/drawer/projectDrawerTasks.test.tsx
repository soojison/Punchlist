import { act, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { useDrawerStore } from './useDrawerStore';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';

const s = () => usePunchlistStore.getState();

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activity: [], activeTags: [] });
  useDrawerStore.setState({ item: null, focusTaskId: null, projectPageRequest: null, savedAt: 0 });
});

const seed = () => {
  const a = s().addProject({ title: 'Attic' });
  const b = s().addProject({ title: 'Garage' });
  const first = s().addTask({ projectId: a, title: 'Buy baffles' })!;
  s().addTask({ projectId: a, title: 'Install baffles', blockedByTaskIds: [first] });
  s().addTask({ projectId: b, title: 'Sweep floor' });
  act(() => s().toggleTask(first));
  return { a, b };
};

describe('project drawer', () => {
  it('lists every task in the project with progress, and opens one', () => {
    const { a } = seed();
    act(() => useDrawerStore.getState().open('project', a));
    render(<App />);
    const dlg = screen.getByRole('dialog', { name: 'Project details' });
    const list = within(dlg).getByRole('list', { name: 'Project tasks' });
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('Buy baffles'),
      expect.stringContaining('Install baffles'),
    ]);
    expect(within(dlg).getByText('1/2 done')).toBeInTheDocument();
    expect(within(list).queryByText('Sweep floor')).not.toBeInTheDocument();
    fireEvent.click(within(list).getByRole('button', { name: /Install baffles/ }));
    expect(screen.getByRole('dialog', { name: 'Task details' })).toBeInTheDocument();
  });

  it('opens the Projects page with that project selected', () => {
    const { b } = seed();
    act(() => useDrawerStore.getState().open('project', b));
    render(<App />);
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Project details' })).getByRole('button', { name: /Open project page/ }));
    expect(screen.queryByRole('dialog', { name: 'Project details' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Projects & Dependencies' })).toHaveAttribute('aria-current', 'page');
    expect(within(screen.getByRole('complementary', { name: 'Projects' })).getByRole('button', { name: /Garage/ })).toHaveAttribute('aria-current', 'true');
    expect(useDrawerStore.getState().projectPageRequest).toBeNull();
  });
});
