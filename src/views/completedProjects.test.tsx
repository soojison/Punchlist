import { act, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../App';
import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';

const s = () => usePunchlistStore.getState();

beforeEach(() => {
  localStorage.clear();
  usePunchlistStore.setState({ ...emptyData(), activity: [], activeTags: [] });
});

const side = () => within(screen.getByRole('complementary', { name: 'Projects' }));
const open = () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Projects & Dependencies' }));
};

describe('completed projects in the list', () => {
  const seed = () => {
    const a = s().addProject({ title: 'Attic' });
    const b = s().addProject({ title: 'Garage' });
    const c = s().addProject({ title: 'Bath' });
    s().updateProject(b, { status: 'Completed' });
    return { a, b, c };
  };

  it('puts the new-project box first and finished projects under a divider', () => {
    seed();
    open();
    const aside = screen.getByRole('complementary', { name: 'Projects' });
    expect(aside.firstElementChild!.tagName).toBe('FORM');
    const ongoing = aside.querySelector('ul')!;
    expect(within(ongoing).getByRole('button', { name: /Attic/ })).toBeInTheDocument();
    expect(within(ongoing).queryByRole('button', { name: /Garage/ })).not.toBeInTheDocument();
    const done = side().getByRole('list', { name: 'Completed projects' });
    expect(within(done).getByRole('button', { name: /Garage/ })).toBeInTheDocument();
    expect(side().getByRole('button', { name: 'Completed (1)' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('has no Completed section when nothing is finished', () => {
    s().addProject({ title: 'Attic' });
    open();
    expect(side().queryByRole('button', { name: /Completed/ })).not.toBeInTheDocument();
  });

  it('folds on a phone-sized screen, but opens for a finished project you are viewing', () => {
    const { b } = seed();
    const original = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    try {
      open();
      expect(side().getByRole('button', { name: 'Completed (1)' })).toHaveAttribute('aria-expanded', 'false');
      expect(side().queryByRole('list', { name: 'Completed projects' })).not.toBeInTheDocument();
      fireEvent.click(side().getByRole('button', { name: 'Completed (1)' }));
      expect(side().getByRole('button', { name: /Garage/ })).toBeInTheDocument();
      fireEvent.click(side().getByRole('button', { name: 'Completed (1)' }));
      expect(side().queryByRole('list', { name: 'Completed projects' })).not.toBeInTheDocument();
      fireEvent.click(side().getByRole('button', { name: 'Completed (1)' }));
      fireEvent.click(side().getByRole('button', { name: /Garage/ }));
      fireEvent.click(side().getByRole('button', { name: 'Completed (1)' }));
      expect(side().getByRole('list', { name: 'Completed projects' })).toBeInTheDocument();
      expect(b).toBeTruthy();
    } finally {
      window.matchMedia = original;
    }
  });

  it('moves a project down when it is completed and defaults to an ongoing one', () => {
    const { a } = seed();
    act(() => s().updateProject(a, { status: 'Completed' }));
    open();
    const open1 = within(screen.getByRole('complementary', { name: 'Projects' }).querySelector('ul')!);
    expect(open1.getByRole('button', { name: /Bath/ })).toHaveAttribute('aria-current', 'true');
  });
});
