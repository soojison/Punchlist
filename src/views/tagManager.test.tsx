import { act, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { projectMatchesTags, getTagUsage } from '../store/selectors';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';

const s = () => usePunchlistStore.getState();

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  usePunchlistStore.setState({ ...emptyData(), activity: [], activeTags: [] });
});
afterEach(() => { vi.restoreAllMocks(); });

const seed = () => {
  const attic = s().addProject({ title: 'Attic', tags: ['#attic'] });
  const garage = s().addProject({ title: 'Garage', tags: ['#garage'] });
  const t1 = s().addTask({ projectId: attic, title: 'Seal vents', tags: ['#attic', '#hvac'] })!;
  s().addTask({ projectId: garage, title: 'Sweep floor' });
  s().addOrder({ projectId: attic, name: 'Baffles', tags: ['#attic'] });
  s().addDistress({ title: 'Cold upstairs', distressLevel: 2, tags: ['#attic'] });
  return { attic, garage, t1 };
};

describe('tag store actions', () => {
  it('renames everywhere, merges into an existing tag, and follows the active filter', () => {
    const { attic, t1 } = seed();
    act(() => s().toggleTagFilter('#attic'));
    act(() => s().renameTag('#attic', 'Loft'));
    expect(s().projects.find((p) => p.id === attic)!.tags).toEqual(['#loft']);
    expect(s().tasks.find((t) => t.id === t1)!.tags).toEqual(['#loft', '#hvac']);
    expect(s().orders[0].tags).toEqual(['#loft']);
    expect(s().distress[0].tags).toEqual(['#loft']);
    expect(s().activeTags).toEqual(['#loft']);
    act(() => s().renameTag('#loft', '#hvac'));
    expect(s().tasks.find((t) => t.id === t1)!.tags).toEqual(['#hvac']);
    expect(s().activeTags).toEqual(['#hvac']);
  });

  it('leaves untouched items alone and ignores an empty new name', () => {
    const { garage } = seed();
    const before = s().projects.find((p) => p.id === garage)!;
    act(() => s().renameTag('#attic', '#loft'));
    expect(s().projects.find((p) => p.id === garage)).toBe(before);
    act(() => s().renameTag('#loft', '   '));
    expect(s().orders[0].tags).toEqual(['#loft']);
  });

  it('removes a tag from everything and from the active filter', () => {
    const { t1 } = seed();
    act(() => s().toggleTagFilter('#attic'));
    act(() => s().deleteTag('#attic'));
    expect(s().tasks.find((t) => t.id === t1)!.tags).toEqual(['#hvac']);
    expect(s().projects.every((p) => !p.tags.includes('#attic'))).toBe(true);
    expect(s().activeTags).toEqual([]);
  });
});

describe('selectors', () => {
  it('counts tag usage and matches projects by their own or their tasks\' tags', () => {
    const { attic, garage } = seed();
    const usage = getTagUsage({ ...s() });
    expect(usage.find((u) => u.tag === '#attic')).toMatchObject({ projects: 1, tasks: 1, orders: 1, distress: 1, total: 4 });
    expect(projectMatchesTags({ ...s() }, attic, ['#hvac'])).toBe(true);
    expect(projectMatchesTags({ ...s() }, garage, ['#hvac'])).toBe(false);
    expect(projectMatchesTags({ ...s() }, garage, [])).toBe(true);
    expect(projectMatchesTags({ ...s() }, null, ['#attic'])).toBe(false);
  });
});

describe('Manage tags dialog', () => {
  it('lists tags with usage, renames and removes', () => {
    seed();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Manage tags' }));
    const dlg = screen.getByRole('dialog', { name: 'Manage tags' });
    const list = within(dlg).getByRole('list', { name: 'Tags' });
    expect(within(list).getByText('1 project · 1 task · 1 order · 1 friction entry')).toBeInTheDocument();
    fireEvent.click(within(list).getByRole('button', { name: 'Rename #attic' }));
    fireEvent.change(within(list).getByLabelText('New name for #attic'), { target: { value: 'loft' } });
    fireEvent.submit(within(list).getByLabelText('New name for #attic'));
    expect(s().projects[0].tags).toEqual(['#loft']);
    fireEvent.click(within(list).getByRole('button', { name: 'Remove #hvac' }));
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('1 task'));
    expect(s().tasks[0].tags).toEqual(['#loft']);
  });

  it('keeps the tag when the removal is declined', () => {
    seed();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Manage tags' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove #hvac' }));
    expect(s().tasks[0].tags).toContain('#hvac');
  });
});

describe('tags on the Projects page', () => {
  it('narrows the project list, and the tasks and parts inside the selected project', () => {
    const { attic } = seed();
    s().addTask({ projectId: attic, title: 'Paint trim' });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Projects & Dependencies' }));
    const side = () => within(screen.getByRole('complementary', { name: 'Projects' }));
    expect(side().getByRole('button', { name: /Garage/ })).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('group', { name: 'Filter by tag' })).getByRole('button', { name: '#hvac' }));
    expect(side().queryByRole('button', { name: /Garage/ })).not.toBeInTheDocument();
    expect(side().getByRole('button', { name: /Attic/ })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('#hvac');
    expect(screen.getByText('Seal vents')).toBeInTheDocument();
    expect(screen.queryByText('Paint trim')).not.toBeInTheDocument();
    expect(screen.queryByText('Baffles')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show everything' }));
    expect(screen.getByText('Paint trim')).toBeInTheDocument();
    expect(side().getByRole('button', { name: /Garage/ })).toBeInTheDocument();
  });

  it('a project tag alone is enough, since its tasks inherit it', () => {
    const { garage } = seed();
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Projects & Dependencies' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Filter by tag' })).getByRole('button', { name: '#garage' }));
    expect(within(screen.getByRole('complementary', { name: 'Projects' })).getByRole('button', { name: /Garage/ })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByText('Sweep floor')).toBeInTheDocument();
    expect(garage).toBeTruthy();
  });
});
