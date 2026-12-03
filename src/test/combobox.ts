import { fireEvent, screen, within } from '@testing-library/react';

const scope = (root?: HTMLElement | null) => (root ? within(root) : screen);

/** Focus a Combobox so its list opens; returns the input. */
export function openCombobox(name: string, root?: HTMLElement | null) {
  const input = scope(root).getByRole('combobox', { name });
  fireEvent.focus(input);
  return input;
}

/** Open a Combobox, optionally type a search, and click an option. */
export function pickOption(name: string, option: string | RegExp, root?: HTMLElement | null, search?: string) {
  const input = openCombobox(name, root);
  if (search !== undefined) fireEvent.change(input, { target: { value: search } });
  fireEvent.click(scope(root).getByRole('option', { name: option }));
}

/** Option labels currently offered (opens the list). */
export function optionLabels(name: string, root?: HTMLElement | null, search?: string): string[] {
  const input = openCombobox(name, root);
  if (search !== undefined) fireEvent.change(input, { target: { value: search } });
  return scope(root).queryAllByRole('option').map((o) => o.textContent ?? '');
}
