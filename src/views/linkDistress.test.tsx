import { act, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { getActionQueue } from '../store/selectors';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';
import { useDrawerStore } from '../drawer/useDrawerStore';
import { optionLabels, pickOption } from '../test/combobox';
import { TODAY } from '../test/factories';

const s = () => usePunchlistStore.getState();
const tab = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activity: [], activeTags: [] });
  useDrawerStore.setState({ item: null, savedAt: 0 });
});

/** A project that was made first, and a pain point logged afterwards. */
const seed = () => {
  const pid = s().addProject({ title: 'Seal window' });
  const task = s().addTask({ projectId: pid, title: 'Buy sealant', priority: 'Low' })!;
  const did = s().addDistress({ title: 'Cold draft', distressLevel: 3 });
  return { pid, task, did };
};

describe('linkDistress', () => {
  it('links both ways and marks the pain point In Progress', () => {
    const { pid, did } = seed();
    expect(s().linkDistress(did, pid)).toBe(true);
    expect(s().distress[0]).toMatchObject({ linkedProjectId: pid, status: 'In Progress' });
    expect(s().projects[0].sourceDistressId).toBe(did);
  });

  it('makes the project\'s tasks score higher for the distress they relieve', () => {
    const { pid, did } = seed();
    const data = () => ({ projects: s().projects, distress: s().distress, orders: s().orders, tasks: s().tasks });
    const before = getActionQueue(data(), [], TODAY)[0].score.distress;
    s().linkDistress(did, pid);
    const after = getActionQueue(data(), [], TODAY)[0];
    expect(before).toBe(0);
    expect(after.score.distress).toBeGreaterThan(0);
    expect(after.distress?.id).toBe(did);
  });

  it('keeps a Resolved pain point Resolved', () => {
    const { pid, did } = seed();
    s().updateDistress(did, { status: 'Resolved' });
    s().linkDistress(did, pid);
    expect(s().distress[0].status).toBe('Resolved');
  });

  it('refuses a project that already solves a different pain point, and unknown ids', () => {
    const { pid, did } = seed();
    s().linkDistress(did, pid);
    const other = s().addDistress({ title: 'Squeaky door', distressLevel: 1 });
    expect(s().linkDistress(other, pid)).toBe(false);
    expect(s().projects[0].sourceDistressId).toBe(did);
    expect(s().distress.find((d) => d.id === other)!.linkedProjectId).toBeNull();
    expect(s().linkDistress('nope', pid)).toBe(false);
    expect(s().linkDistress(other, 'nope')).toBe(false);
  });

  it('is a no-op when already linked to the same project', () => {
    const { pid, did } = seed();
    s().linkDistress(did, pid);
    const before = s().projects[0];
    expect(s().linkDistress(did, pid)).toBe(false);
    expect(s().projects[0]).toBe(before);
  });

  it('moves a pain point to another project and detaches the old one', () => {
    const { pid, did } = seed();
    const p2 = s().addProject({ title: 'Insulate attic' });
    s().linkDistress(did, pid);
    expect(s().linkDistress(did, p2)).toBe(true);
    expect(s().projects.find((p) => p.id === pid)!.sourceDistressId).toBeNull();
    expect(s().projects.find((p) => p.id === p2)!.sourceDistressId).toBe(did);
    expect(s().distress[0].linkedProjectId).toBe(p2);
  });

  it('unlinks, returning the pain point to Logged; unlinking an unlinked one does nothing', () => {
    const { pid, did } = seed();
    expect(s().linkDistress(did, null)).toBe(false);
    s().linkDistress(did, pid);
    expect(s().linkDistress(did, null)).toBe(true);
    expect(s().distress[0]).toMatchObject({ linkedProjectId: null, status: 'Logged' });
    expect(s().projects[0].sourceDistressId).toBeNull();
  });
});

describe('from the pain point', () => {
  it('lists only projects that have no pain point and links the chosen one', () => {
    const { did } = seed();
    const taken = s().addProject({ title: 'Already solving' });
    const other = s().addDistress({ title: 'Squeaky door', distressLevel: 1 });
    s().linkDistress(other, taken);
    render(<App />);
    tab('Distress & Friction Log');
    const card = screen.getByText('Cold draft').closest('li') as HTMLElement;
    expect(optionLabels('Link "Cold draft" to an existing project', card)).toEqual(['Seal window']);
    pickOption('Link "Cold draft" to an existing project', 'Seal window', card);
    expect(s().distress.find((d) => d.id === did)).toMatchObject({ status: 'In Progress' });
    expect(within(card).getByRole('button', { name: 'Action Plan: Seal window →' })).toBeInTheDocument();
    expect(within(card).queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('does not offer linking when there is no project to link to, or it is resolved', () => {
    s().addDistress({ title: 'Cold draft', distressLevel: 3 });
    render(<App />);
    tab('Distress & Friction Log');
    const card = screen.getByText('Cold draft').closest('li') as HTMLElement;
    expect(within(card).queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('can be unlinked from the card', () => {
    const { pid, did } = seed();
    s().linkDistress(did, pid);
    render(<App />);
    tab('Distress & Friction Log');
    fireEvent.click(screen.getByRole('button', { name: 'Unlink from Seal window' }));
    expect(s().distress[0].linkedProjectId).toBeNull();
    expect(screen.getByRole('button', { name: 'Turn into Project Plan' })).toBeInTheDocument();
  });

  it('linking does not open the drawer', () => {
    seed();
    render(<App />);
    tab('Distress & Friction Log');
    const card = screen.getByText('Cold draft').closest('li') as HTMLElement;
    pickOption('Link "Cold draft" to an existing project', 'Seal window', card);
    expect(screen.queryByRole('dialog', { name: /details/ })).not.toBeInTheDocument();
  });
});

describe('from the project', () => {
  it('offers open, unlinked pain points and links the chosen one', () => {
    const { pid } = seed();
    const resolved = s().addDistress({ title: 'Old noise', distressLevel: 1 });
    s().updateDistress(resolved, { status: 'Resolved' });
    render(<App />);
    tab('Projects & Dependencies');
    const header = screen.getByRole('progressbar', { name: 'Project progress' }).closest('div.cursor-pointer') as HTMLElement;
    expect(optionLabels('Link a pain point to this project', header)).toEqual(['Cold draft (Driving Me Crazy)']);
    pickOption('Link a pain point to this project', /Cold draft/);
    expect(s().projects.find((p) => p.id === pid)!.sourceDistressId).toBe(s().distress[0].id);
    expect(screen.getByText('Solving: Driving Me Crazy')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: /details/ })).not.toBeInTheDocument();
  });

  it('shows Unlink instead of the picker once linked, and unlinks', () => {
    const { pid, did } = seed();
    s().linkDistress(did, pid);
    render(<App />);
    tab('Projects & Dependencies');
    expect(screen.queryByRole('combobox', { name: 'Link a pain point to this project' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Unlink pain point "Cold draft"' }));
    expect(s().projects[0].sourceDistressId).toBeNull();
    expect(screen.queryByText(/Solving:/)).not.toBeInTheDocument();
  });

  it('hides the picker when no pain point is free', () => {
    s().addProject({ title: 'Seal window' });
    render(<App />);
    tab('Projects & Dependencies');
    expect(screen.queryByRole('combobox', { name: 'Link a pain point to this project' })).not.toBeInTheDocument();
  });
});

describe('context filters card', () => {
  it('groups tags into Room / Work / Item rows and shows a clear count', () => {
    const pid = s().addProject({ title: 'P', tags: ['kitchen'] });
    s().addTask({ projectId: pid, title: 'T', tags: ['plumbing', 'desk'] });
    render(<App />);
    const bar = within(screen.getByRole('group', { name: 'Filter by tag' }));
    expect(bar.getByText('Context Filters')).toBeInTheDocument();
    ['Room:', 'Work:', 'Item:'].forEach((label) => expect(bar.getByText(label)).toBeInTheDocument());
    expect(bar.queryByText('Action:')).not.toBeInTheDocument();
    expect(bar.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
    fireEvent.click(bar.getByRole('button', { name: '#kitchen' }));
    fireEvent.click(bar.getByRole('button', { name: '#desk' }));
    expect(bar.getByRole('button', { name: 'Clear' })).toHaveTextContent('Clear (2)');
    act(() => { fireEvent.click(bar.getByRole('button', { name: 'Clear' })); });
    expect(s().activeTags).toEqual([]);
  });

  it('is hidden when there are no tags at all', () => {
    render(<App />);
    expect(screen.queryByRole('group', { name: 'Filter by tag' })).not.toBeInTheDocument();
  });
});
