import {
  act, fireEvent, render, screen, within,
} from '@testing-library/react';
import App from '../App';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';
import { useDrawerStore } from './useDrawerStore';
import { optionLabels, pickOption } from '../test/combobox';

const s = () => usePunchlistStore.getState();

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activeTags: [] });
  useDrawerStore.setState({ item: null, savedAt: 0 });
});
afterEach(() => { vi.useRealTimers(); });

const seed = () => {
  const pid = s().addProject({ title: 'Entry' });
  const a = s().addTask({ projectId: pid, title: 'Patch drywall' })!;
  const b = s().addTask({ projectId: pid, title: 'Mount hooks', blockedByTaskIds: [a] })!;
  const oid = s().addOrder({ projectId: pid, name: 'Anchors', status: 'Delivered' })!;
  return {
    pid, a, b, oid,
  };
};

const drawer = () => screen.getByRole('dialog', { name: /details/ });

describe('opening the drawer', () => {
  it('opens when the card body is clicked, but not when its checkbox is', () => {
    const { a } = seed();
    render(<App />);
    fireEvent.click(screen.getByLabelText('Complete Patch drywall'));
    expect(screen.queryByRole('dialog', { name: /details/ })).not.toBeInTheDocument();
    expect(s().tasks.find((t) => t.id === a)!.completed).toBe(true);

    act(() => s().toggleTask(a));
    fireEvent.click(screen.getByText('Entry'));
    expect(drawer()).toHaveAccessibleName('Task details');
    expect(within(drawer()).getByLabelText('Title')).toHaveValue('Patch drywall');
  });

  it('opens order and distress cards, and closes on Esc', () => {
    seed();
    s().addDistress({ title: 'Squeaky door' });
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Distress & Friction Log' }));
    fireEvent.click(screen.getByText('Squeaky door'));
    expect(drawer()).toHaveAccessibleName('Distress details');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Orders & Deliveries' }));
    fireEvent.click(screen.getByRole('button', { name: 'Anchors' }));
    expect(drawer()).toHaveAccessibleName('Order details');
  });
});

describe('autosave', () => {
  it('saves a title on blur and shows Saved', () => {
    const { a } = seed();
    render(<App />);
    act(() => useDrawerStore.getState().open('task', a));
    const title = within(drawer()).getByLabelText('Title');
    fireEvent.change(title, { target: { value: 'Patch the drywall' } });
    expect(s().tasks.find((t) => t.id === a)!.title).toBe('Patch drywall');
    fireEvent.blur(title);
    expect(s().tasks.find((t) => t.id === a)!.title).toBe('Patch the drywall');
    expect(within(drawer()).getByRole('status')).toHaveTextContent('Saved');
  });

  it('saves notes 500ms after the last keystroke', () => {
    vi.useFakeTimers();
    const { a } = seed();
    render(<App />);
    act(() => useDrawerStore.getState().open('task', a));
    const notes = within(drawer()).getByLabelText('Notes');
    fireEvent.change(notes, { target: { value: 'Use 1/4-inch masonry bit' } });
    act(() => { vi.advanceTimersByTime(499); });
    expect(s().tasks.find((t) => t.id === a)!.notes).toBeUndefined();
    act(() => { vi.advanceTimersByTime(1); });
    expect(s().tasks.find((t) => t.id === a)!.notes).toBe('Use 1/4-inch masonry bit');
  });

  it('flushes pending edits when the drawer closes', () => {
    vi.useFakeTimers();
    const { a } = seed();
    render(<App />);
    act(() => useDrawerStore.getState().open('task', a));
    fireEvent.change(within(drawer()).getByLabelText('Notes'), { target: { value: 'unsaved' } });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(s().tasks.find((t) => t.id === a)!.notes).toBe('unsaved');
  });

  it('ignores an emptied title instead of saving it', () => {
    const { a } = seed();
    render(<App />);
    act(() => useDrawerStore.getState().open('task', a));
    const title = within(drawer()).getByLabelText('Title');
    fireEvent.change(title, { target: { value: '   ' } });
    fireEvent.blur(title);
    expect(s().tasks.find((t) => t.id === a)!.title).toBe('Patch drywall');
  });
});

describe('task details', () => {
  it('lists blockers, unlinks them, and shows what the task unlocks', () => {
    const { a, b } = seed();
    render(<App />);
    act(() => useDrawerStore.getState().open('task', b));
    fireEvent.click(within(drawer()).getByRole('button', { name: /Unlink Requires: Patch drywall/ }));
    expect(s().tasks.find((t) => t.id === b)!.blockedByTaskIds).toEqual([]);

    act(() => useDrawerStore.getState().open('task', a));
    expect(within(drawer()).getByText('No tasks are waiting on this one.')).toBeInTheDocument();
  });

  it('adds blockers from a dropdown and links to downstream tasks', () => {
    const { a, b, oid } = seed();
    render(<App />);
    act(() => useDrawerStore.getState().open('task', b));
    pickOption('Add blocker', 'Order: Anchors', drawer());
    expect(s().tasks.find((t) => t.id === b)!.blockedByOrderIds).toEqual([oid]);

    act(() => useDrawerStore.getState().open('task', a));
    fireEvent.click(within(drawer()).getByRole('button', { name: 'Mount hooks' }));
    expect(within(drawer()).getByLabelText('Title')).toHaveValue('Mount hooks');
  });

  it('does not offer blockers that would create a loop', () => {
    const { a } = seed();
    render(<App />);
    act(() => useDrawerStore.getState().open('task', a));
    const labels = optionLabels('Add blocker', drawer());
    expect(labels).not.toContain('Task: Mount hooks');
    expect(labels).toContain('Order: Anchors');
  });

  it('manages the micro-checklist', () => {
    const { a } = seed();
    render(<App />);
    act(() => useDrawerStore.getState().open('task', a));
    fireEvent.change(within(drawer()).getByLabelText('New checklist item'), { target: { value: 'Find stud' } });
    fireEvent.click(within(drawer()).getByRole('button', { name: 'Add' }));
    expect(s().tasks.find((t) => t.id === a)!.subtasks).toMatchObject([{ text: 'Find stud', done: false }]);

    fireEvent.click(within(drawer()).getByLabelText('Done: Find stud'));
    expect(s().tasks.find((t) => t.id === a)!.subtasks![0].done).toBe(true);
    expect(s().tasks.find((t) => t.id === a)!.completed).toBe(false);

    fireEvent.click(within(drawer()).getByRole('button', { name: 'Delete Find stud' }));
    expect(s().tasks.find((t) => t.id === a)!.subtasks).toEqual([]);
  });

  it('adds and removes links, rejecting unsafe URLs', () => {
    const { a } = seed();
    render(<App />);
    act(() => useDrawerStore.getState().open('task', a));
    const add = () => fireEvent.click(within(drawer()).getByRole('button', { name: 'Add Link' }));

    fireEvent.change(within(drawer()).getByLabelText('Link URL'), { target: { value: 'javascript:alert(1)' } });
    add();
    expect(within(drawer()).getByRole('alert')).toHaveTextContent('valid http(s) link');
    expect(s().tasks.find((t) => t.id === a)!.referenceLinks).toBeUndefined();

    fireEvent.change(within(drawer()).getByLabelText('Link label'), { target: { value: 'Tutorial' } });
    fireEvent.change(within(drawer()).getByLabelText('Link URL'), { target: { value: 'youtube.com/watch?v=1' } });
    add();
    expect(s().tasks.find((t) => t.id === a)!.referenceLinks).toEqual([{ label: 'Tutorial', url: 'https://youtube.com/watch?v=1' }]);
    expect(within(drawer()).getByRole('link', { name: 'Tutorial' })).toHaveAttribute('href', 'https://youtube.com/watch?v=1');

    fireEvent.click(within(drawer()).getByRole('button', { name: 'Remove link Tutorial' }));
    expect(s().tasks.find((t) => t.id === a)!.referenceLinks).toEqual([]);
  });

  it('renders Markdown and toggles checklist items from the preview', () => {
    const { a } = seed();
    s().updateTask(a, { notes: '## Tools\n- [ ] Drill\n- [x] Level\n\n**Shut off breaker #4**' });
    render(<App />);
    act(() => useDrawerStore.getState().open('task', a));
    const preview = within(drawer()).getByTestId('notes-preview');
    expect(within(preview).getByRole('heading', { name: 'Tools' })).toBeInTheDocument();
    expect(within(preview).getByText('Shut off breaker #4').tagName).toBe('STRONG');

    fireEvent.click(within(preview).getByLabelText('Checklist item 1'));
    expect(s().tasks.find((t) => t.id === a)!.notes).toBe('## Tools\n- [x] Drill\n- [x] Level\n\n**Shut off breaker #4**');
  });

  it('does not render raw HTML from notes', () => {
    const { a } = seed();
    s().updateTask(a, { notes: '<img src=x onerror=alert(1)> hi' });
    render(<App />);
    act(() => useDrawerStore.getState().open('task', a));
    expect(within(drawer()).getByTestId('notes-preview').querySelector('img')).toBeNull();
  });

  it('marks done from the header and breadcrumbs to the project', () => {
    const { a, pid } = seed();
    render(<App />);
    act(() => useDrawerStore.getState().open('task', a));
    fireEvent.click(within(drawer()).getByRole('button', { name: 'Mark Done' }));
    expect(s().tasks.find((t) => t.id === a)!.completed).toBe(true);
    expect(within(drawer()).getByRole('button', { name: 'Reopen' })).toBeInTheDocument();

    fireEvent.click(within(drawer()).getByRole('button', { name: 'Entry' }));
    expect(drawer()).toHaveAccessibleName('Project details');
    expect(within(drawer()).getByLabelText('Title')).toHaveValue(s().projects.find((p) => p.id === pid)!.title);
  });
});

describe('order details', () => {
  it('reveals return instructions only when the order needs a return, and saves them', () => {
    const { oid } = seed();
    render(<App />);
    act(() => useDrawerStore.getState().open('order', oid));
    expect(within(drawer()).queryByLabelText('Return instructions')).not.toBeInTheDocument();

    fireEvent.click(within(drawer()).getByRole('button', { name: 'Flag for Return' }));
    expect(s().orders.find((o) => o.id === oid)!.status).toBe('Needs Return');
    const box = within(drawer()).getByLabelText('Return instructions');
    fireEvent.change(box, { target: { value: 'Drop off QR code by Jan 15' } });
    fireEvent.blur(box);
    expect(s().orders.find((o) => o.id === oid)!.returnInstructions).toBe('Drop off QR code by Jan 15');
    expect(within(drawer()).getByRole('button', { name: 'Order Replacement' })).toBeInTheDocument();
  });

  it('saves order number and only links valid tracking URLs', () => {
    const { oid } = seed();
    render(<App />);
    act(() => useDrawerStore.getState().open('order', oid));
    const num = within(drawer()).getByLabelText('Order number', { selector: 'input' });
    fireEvent.change(num, { target: { value: '113-445' } });
    fireEvent.blur(num);
    expect(s().orders.find((o) => o.id === oid)!.orderNumber).toBe('113-445');

    const track = within(drawer()).getByLabelText('Tracking link', { selector: 'input' });
    fireEvent.change(track, { target: { value: 'javascript:alert(1)' } });
    fireEvent.blur(track);
    expect(within(drawer()).queryByRole('link', { name: 'Open tracking link' })).not.toBeInTheDocument();
    expect(within(drawer()).getByText('Not a valid http(s) link.')).toBeInTheDocument();

    fireEvent.change(track, { target: { value: 'https://track.example.com/1Z' } });
    fireEvent.blur(track);
    expect(within(drawer()).getByRole('link', { name: 'Open tracking link' })).toHaveAttribute('href', 'https://track.example.com/1Z');
  });

  it('lists unlocked tasks and jumps to them', () => {
    const { b, oid } = seed();
    s().updateTask(b, { blockedByOrderIds: [oid] });
    render(<App />);
    act(() => useDrawerStore.getState().open('order', oid));
    fireEvent.click(within(drawer()).getByRole('button', { name: 'Mount hooks' }));
    expect(drawer()).toHaveAccessibleName('Task details');
  });
});

describe('project and distress details', () => {
  it('edits project notes and completes it', () => {
    const { pid } = seed();
    render(<App />);
    act(() => useDrawerStore.getState().open('project', pid));
    const notes = within(drawer()).getByLabelText('Notes');
    fireEvent.change(notes, { target: { value: 'Paint: SW 7015' } });
    fireEvent.blur(notes);
    expect(s().projects[0].notes).toBe('Paint: SW 7015');
    fireEvent.click(within(drawer()).getByRole('button', { name: 'Mark Completed' }));
    expect(s().projects[0].status).toBe('Completed');
  });

  it('edits distress notes/level and starts the project wizard', () => {
    const id = s().addDistress({ title: 'Draft', distressLevel: 1 });
    render(<App />);
    act(() => useDrawerStore.getState().open('distress', id));
    fireEvent.change(within(drawer()).getByLabelText('Distress level'), { target: { value: '3' } });
    expect(s().distress[0].distressLevel).toBe(3);
    fireEvent.click(within(drawer()).getByRole('button', { name: 'Turn into Project Plan' }));
    expect(screen.getByRole('dialog', { name: 'Turn into Project Plan' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create project' }));
    expect(s().projects).toHaveLength(1);
    expect(drawer()).toHaveAccessibleName('Project details');
  });

  it('closes itself when the item is deleted', () => {
    const { a } = seed();
    render(<App />);
    act(() => useDrawerStore.getState().open('task', a));
    act(() => s().deleteTask(a));
    expect(screen.queryByRole('dialog', { name: /details/ })).not.toBeInTheDocument();
  });
});
