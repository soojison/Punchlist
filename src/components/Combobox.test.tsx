import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import Combobox, { type ComboOption } from './Combobox';
import Modal from './Modal';
import { optionLabels, pickOption } from '../test/combobox';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';
import { AddTaskForm } from './forms';

const OPTIONS: ComboOption[] = [
  { value: 'a', label: 'Brass hooks', group: 'Orders', hint: 'Entryway' },
  { value: 'b', label: 'Drywall anchors', group: 'Orders' },
  { value: 'c', label: 'Patch drywall', group: 'Tasks' },
];

describe('Combobox', () => {
  it('opens on focus, lists everything under group headings, and closes on blur', () => {
    render(<Combobox label="Pick" options={OPTIONS} onSelect={vi.fn()} />);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    const input = screen.getByRole('combobox', { name: 'Pick' });
    fireEvent.focus(input);
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Brass hooks', 'Drywall anchors', 'Patch drywall']);
    expect(screen.getByText('Orders')).toBeInTheDocument();
    expect(screen.getByText('Tasks')).toBeInTheDocument();
    fireEvent.blur(input);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('filters as you type: every word must match, in the label, hint or group', () => {
    render(<Combobox label="Pick" options={OPTIONS} onSelect={vi.fn()} />);
    expect(optionLabels('Pick', null, 'drywall')).toEqual(['Drywall anchors', 'Patch drywall']);
    expect(optionLabels('Pick', null, 'DRYWALL anch')).toEqual(['Drywall anchors']);
    expect(optionLabels('Pick', null, 'entryway')).toEqual(['Brass hooks']);
    expect(optionLabels('Pick', null, 'tasks')).toEqual(['Patch drywall']);
    expect(optionLabels('Pick', null, 'zzz')).toEqual([]);
    expect(screen.getByText('No matches')).toBeInTheDocument();
  });

  it('picks with a click, then clears and closes (add mode)', () => {
    const onSelect = vi.fn();
    render(<Combobox label="Pick" options={OPTIONS} onSelect={onSelect} />);
    pickOption('Pick', 'Patch drywall', null, 'patch');
    expect(onSelect).toHaveBeenCalledWith('c');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Pick' })).toHaveValue('');
  });

  it('works from the keyboard: arrows move, Enter picks, and does not submit a form', () => {
    const onSelect = vi.fn();
    const onSubmit = vi.fn((e) => e.preventDefault());
    render(<form onSubmit={onSubmit}><Combobox label="Pick" options={OPTIONS} onSelect={onSelect} /></form>);
    const input = screen.getByRole('combobox', { name: 'Pick' });
    fireEvent.keyDown(input, { key: 'ArrowDown' }); // opens on the first option
    expect(input).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' }); // stops at the last
    expect(screen.getByRole('option', { name: 'Patch drywall' })).toHaveAttribute('aria-selected', 'true');
    expect(input).toHaveAttribute('aria-activedescendant', screen.getByRole('option', { name: 'Patch drywall' }).id);
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith('b');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('typing resets the highlight to the first match', () => {
    const onSelect = vi.fn();
    render(<Combobox label="Pick" options={OPTIONS} onSelect={onSelect} />);
    const input = screen.getByRole('combobox', { name: 'Pick' });
    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.change(input, { target: { value: 'drywall' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith('b');
  });

  it('Enter with nothing highlighted does nothing', () => {
    const onSelect = vi.fn();
    render(<Combobox label="Pick" options={OPTIONS} onSelect={onSelect} />);
    const input = screen.getByRole('combobox', { name: 'Pick' });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'zzz' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('select mode shows the current value, offers all options on focus, and marks the current one', () => {
    function Harness() {
      const [v, setV] = useState('b');
      return <Combobox label="Pick" value={v} options={OPTIONS} onSelect={setV} />;
    }
    render(<Harness />);
    const input = screen.getByRole('combobox', { name: 'Pick' });
    expect(input).toHaveValue('Drywall anchors');
    fireEvent.focus(input);
    expect(input).toHaveValue(''); // empty search while open, so nothing is filtered out
    expect(screen.getAllByRole('option')).toHaveLength(3);
    fireEvent.click(screen.getByRole('option', { name: 'Brass hooks' }));
    expect(input).toHaveValue('Brass hooks');
  });

  it('Esc closes the list but not the dialog around it; a second Esc closes the dialog', () => {
    const onClose = vi.fn();
    render(
      <Modal title="Dialog" onClose={onClose}>
        <Combobox label="Pick" options={OPTIONS} onSelect={vi.fn()} />
      </Modal>,
    );
    const input = screen.getByRole('combobox', { name: 'Pick' });
    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('re-opens on click after Esc while still focused', () => {
    render(<Combobox label="Pick" options={OPTIONS} onSelect={vi.fn()} />);
    const input = screen.getByRole('combobox', { name: 'Pick' });
    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: 'Escape' });
    fireEvent.click(input);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });
});

describe('typeahead in the Add task form', () => {
  beforeEach(() => {
    localStorage.clear();
    usePunchlistStore.setState({ ...emptyData(), activeTags: [] });
  });

  it('adds blockers by searching, shows them as removable chips, and shares orders from other projects', () => {
    const s = () => usePunchlistStore.getState();
    const a = s().addProject({ title: 'Entry' });
    const b = s().addProject({ title: 'Office' });
    const prior = s().addTask({ projectId: a, title: 'Patch drywall' })!;
    const order = s().addOrder({ projectId: b, name: 'Brackets' })!;
    render(<AddTaskForm projectId={a} />);

    pickOption('Add blocker', 'Task: Patch drywall', null, 'patch');
    pickOption('Add blocker', 'Order: Brackets (from Office)', null, 'brack');
    expect(screen.getByText('Task: Patch drywall')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove blocker Task: Patch drywall' }));
    pickOption('Add blocker', 'Task: Patch drywall', null, 'patch');

    fireEvent.change(screen.getByLabelText('Task'), { target: { value: 'Mount hooks' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add task' }));
    const created = s().tasks.find((t) => t.title === 'Mount hooks')!;
    expect(created.blockedByTaskIds).toEqual([prior]);
    expect(created.blockedByOrderIds).toEqual([order]);
    expect(s().orders[0]).toMatchObject({ projectId: b, alsoUsedIn: [a] });
  });
});
