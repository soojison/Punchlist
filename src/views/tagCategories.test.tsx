import { act, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { defaultTagGroup, matchesTags, tagGroup } from '../lib/tags';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';

const s = () => usePunchlistStore.getState();

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({
    ...emptyData(), activity: [], tagCategories: [], activeTags: [],
  });
});

describe('tag categories', () => {
  it('overrides the built-in guess, and choosing the built-in one clears the override', () => {
    expect(tagGroup('#shelf')).toBe('other');
    act(() => s().setTagGroup('#shelf', 'room'));
    expect(tagGroup('#shelf')).toBe('room');
    expect(s().tagCategories).toEqual([expect.objectContaining({ id: '%23shelf', tag: '#shelf', group: 'room' })]);
    act(() => s().setTagGroup('#shelf', 'trade'));
    expect(s().tagCategories).toHaveLength(1);
    expect(tagGroup('#shelf')).toBe('trade');
    act(() => s().setTagGroup('#shelf', defaultTagGroup('#shelf')));
    expect(s().tagCategories).toEqual([]);
    expect(tagGroup('#shelf')).toBe('other');
  });

  it('changes how filters combine: two tags in one category are either-or, across categories both', () => {
    const item = ['#shelf'];
    act(() => s().setTagGroup('#shelf', 'room'));
    // Different categories: both are required.
    expect(matchesTags(item, ['#shelf', '#nook'])).toBe(false);
    act(() => s().setTagGroup('#nook', 'room'));
    // Same category: either will do.
    expect(matchesTags(item, ['#shelf', '#nook'])).toBe(true);
  });

  it('follows a renamed tag, keeps the target category on a merge, and goes away with a deleted tag', () => {
    const p = s().addProject({ title: 'P', tags: ['#shelf', '#nook'] });
    act(() => s().setTagGroup('#shelf', 'room'));
    act(() => s().renameTag('#shelf', '#cubby'));
    expect(tagGroup('#cubby')).toBe('room');
    expect(s().tagCategories.map((c) => c.tag)).toEqual(['#cubby']);
    act(() => s().setTagGroup('#nook', 'action'));
    act(() => s().renameTag('#cubby', '#nook'));
    expect(tagGroup('#nook')).toBe('action');
    act(() => s().deleteTag('#nook'));
    expect(s().tagCategories).toEqual([]);
    expect(s().projects.find((x) => x.id === p)!.tags).toEqual([]);
  });

  it('is cleared with the rest of the data', () => {
    act(() => s().setTagGroup('#shelf', 'room'));
    act(() => s().clearAll());
    expect(s().tagCategories).toEqual([]);
  });

  it('is picked per tag in Manage tags and regroups the filter card', () => {
    s().addProject({ title: 'P', tags: ['#shelf'] });
    render(<App />);
    const card = () => within(screen.getByRole('group', { name: 'Filter by tag' }));
    expect(card().getByText('Item:')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Manage tags' }));
    const dlg = screen.getByRole('dialog', { name: 'Manage tags' });
    const select = within(dlg).getByLabelText('Category for #shelf') as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.textContent)).toEqual(['Room', 'Work', 'Action', 'Item']);
    expect(select.value).toBe('other');
    fireEvent.change(select, { target: { value: 'room' } });
    expect(s().tagCategories[0]).toMatchObject({ tag: '#shelf', group: 'room' });
    expect(card().getByText('Room:')).toBeInTheDocument();
    expect(card().queryByText('Item:')).not.toBeInTheDocument();
  });
});
