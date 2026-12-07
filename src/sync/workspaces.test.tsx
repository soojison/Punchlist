import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import WorkspacesModal, { type WorkspaceActions } from './WorkspacesModal';
import WorkspaceList from './WorkspaceList';
import { prepareLocalData } from './localData';
import { toWorkspaceInfo } from './workspaceLogic';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';
import { makeTask } from '../test/factories';

const me = { uid: 'u1', name: 'Sam', email: 's@x.com' };
const chicago = toWorkspaceInfo('w1', {
  name: 'Chicago', ownerId: 'u1', members: ['u1', 'u2'], profiles: { u1: { name: 'Sam' }, u2: { name: 'Alex' } },
});
const austin = toWorkspaceInfo('w2', {
  name: 'Austin', ownerId: 'u9', members: ['u9'], profiles: { u9: { name: 'Pat' } },
});

const actions = (): WorkspaceActions => ({
  create: vi.fn().mockResolvedValue(undefined),
  rename: vi.fn().mockResolvedValue(undefined),
  remove: vi.fn().mockResolvedValue(undefined),
  addMember: vi.fn().mockResolvedValue(undefined),
  removeMember: vi.fn().mockResolvedValue(undefined),
  renameMe: vi.fn().mockResolvedValue(undefined),
  switchTo: vi.fn(),
});

const setup = (over: Partial<Parameters<typeof WorkspacesModal>[0]> = {}) => {
  const a = actions();
  render(<WorkspacesModal me={me} isAdmin={false} workspaces={[chicago]} activeId="w1" actions={a} onClose={vi.fn()} {...over} />);
  return a;
};

describe('WorkspacesModal', () => {
  it('creates a workspace from the trimmed-name form', async () => {
    const a = setup();
    const create = screen.getByRole('button', { name: 'Create' });
    expect(create).toBeDisabled();
    fireEvent.change(screen.getByLabelText('New workspace name'), { target: { value: 'Denver' } });
    fireEvent.click(create);
    await waitFor(() => expect(a.create).toHaveBeenCalledWith('Denver'));
  });

  it('renames the selected workspace', async () => {
    const a = setup();
    fireEvent.change(screen.getByLabelText('Workspace name'), { target: { value: 'Chicago 2' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Save name' })[0]);
    await waitFor(() => expect(a.rename).toHaveBeenCalledWith('w1', 'Chicago 2'));
  });

  it('adds a member by user id and removes another member', async () => {
    const a = setup();
    fireEvent.change(screen.getByLabelText('Add someone by user id'), { target: { value: ' u3 ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(a.addMember).toHaveBeenCalledWith('w1', 'u3'));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Alex' }));
    await waitFor(() => expect(a.removeMember).toHaveBeenCalledWith('w1', 'u2'));
  });

  it('only deletes after the workspace name is typed', async () => {
    const a = setup();
    const del = screen.getByRole('button', { name: 'Delete workspace' });
    expect(del).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Type the workspace name to confirm'), { target: { value: 'Chicag' } });
    expect(del).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Type the workspace name to confirm'), { target: { value: 'Chicago' } });
    fireEvent.click(del);
    await waitFor(() => expect(a.remove).toHaveBeenCalledWith('w1'));
  });

  it('hides delete for a member who is not the owner or an admin', () => {
    setup({ workspaces: [austin], activeId: 'w2' });
    expect(screen.queryByRole('button', { name: 'Delete workspace' })).not.toBeInTheDocument();
  });

  it('shows an admin every workspace, marks the ones they are not in, and lets them delete', () => {
    setup({ isAdmin: true, workspaces: [austin, chicago], activeId: 'w1' });
    expect(screen.getByText('All workspaces (admin)')).toBeInTheDocument();
    const list = screen.getByRole('region', { name: 'Your workspaces' });
    expect(within(list).getByText('not a member')).toBeInTheDocument();
    fireEvent.click(within(list).getByRole('button', { name: 'Austin' }));
    expect(screen.getByRole('button', { name: 'Delete workspace' })).toBeInTheDocument();
  });

  it('has the data tools (backup, import, delete) for the open workspace', () => {
    setup();
    const data = within(screen.getByRole('region', { name: 'Data' }));
    expect(data.getByText('Data in Chicago')).toBeInTheDocument();
    ['Export JSON backup', 'Orders CSV', 'Tasks CSV', 'Import JSON…', 'Load sample data', 'Delete all data…'].forEach((n) => {
      expect(data.getByRole('button', { name: n })).toBeInTheDocument();
    });
  });

  it('switches workspace from the list', () => {
    const a = setup({ workspaces: [chicago, austin], activeId: 'w1', isAdmin: true });
    fireEvent.click(screen.getByRole('button', { name: 'Open Austin' }));
    expect(a.switchTo).toHaveBeenCalledWith('w2');
  });

  it('shows a friendly error when an action fails', async () => {
    const a = actions();
    (a.create as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('denied'));
    setup({ actions: a });
    fireEvent.change(screen.getByLabelText('New workspace name'), { target: { value: 'X' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/did not work/);
  });
});

describe('WorkspaceList', () => {
  const list = (over: Partial<Parameters<typeof WorkspaceList>[0]> = {}) => {
    const props = {
      workspaces: [austin, chicago], activeId: 'w1', memberOf: new Set(['w1']), onSwitch: vi.fn(), onManage: vi.fn(), ...over,
    };
    render(<WorkspaceList {...props} />);
    return props;
  };

  it('lists workspaces plus Manage, marks the open one, and switches or opens the dialog', () => {
    const p = list();
    const items = screen.getAllByRole('menuitemradio').map((b) => b.textContent);
    expect(items).toEqual(['Austinnot a member', 'Chicago']);
    expect(screen.getByRole('menuitemradio', { name: /Chicago/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('menuitemradio', { name: /Austin/ })).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Austin/ }));
    expect(p.onSwitch).toHaveBeenCalledWith('w2');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Manage workspaces…' }));
    expect(p.onManage).toHaveBeenCalled();
  });

  it('separates Manage workspaces from the list with a divider', () => {
    const { container } = render(<WorkspaceList workspaces={[austin, chicago]} activeId="w1" memberOf={new Set(['w1'])} onSwitch={vi.fn()} onManage={vi.fn()} />);
    const hr = container.querySelector('hr');
    expect(hr).not.toBeNull();
    expect(hr!.nextElementSibling).toHaveTextContent('Manage workspaces…');
  });
});

describe('prepareLocalData', () => {
  const s = () => usePunchlistStore.getState();
  beforeEach(() => {
    localStorage.clear();
    usePunchlistStore.setState({ ...emptyData(), activity: [], activeTags: [] });
  });

  it('adopts data made while signed out and tags it with the workspace', () => {
    usePunchlistStore.setState({ tasks: [makeTask({ id: 'a' })] });
    prepareLocalData('w1');
    expect(s().tasks).toHaveLength(1);
    expect(localStorage.getItem('punchlist:localWorkspace')).toBe('w1');
  });

  it('keeps data when reopening the same workspace', () => {
    usePunchlistStore.setState({ tasks: [makeTask({ id: 'a' })] });
    prepareLocalData('w1');
    prepareLocalData('w1');
    expect(s().tasks).toHaveLength(1);
  });

  it('drops the previous workspace\'s data, including its activity, when switching', () => {
    usePunchlistStore.setState({ tasks: [makeTask({ id: 'a' })] });
    prepareLocalData('w1');
    s().addProject({ title: 'P' });
    expect(s().activity.length).toBeGreaterThan(0);
    prepareLocalData('w2');
    expect(s().tasks).toEqual([]);
    expect(s().projects).toEqual([]);
    expect(s().activity).toEqual([]);
    expect(localStorage.getItem('punchlist:localWorkspace')).toBe('w2');
  });
});
