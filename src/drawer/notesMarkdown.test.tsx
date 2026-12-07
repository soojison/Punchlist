import { render, screen, within } from '@testing-library/react';
import { NotesEditor } from './fields';

const TABLE = `Sizes:

| Room | Width | Qty |
| --- | --- | --- |
| Hall | 36in | 2 |
| Attic | 24in | 4 |

~~old plan~~ and **bold** and [guide](https://example.com)

1. first
2. second`;

describe('notes markdown', () => {
  it('renders GitHub-style tables, strikethrough, links and numbered lists in the preview', () => {
    render(<NotesEditor value={TABLE} onSave={() => {}} />);
    const preview = screen.getByTestId('notes-preview');
    const table = within(preview).getByRole('table');
    expect(within(table).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Room', 'Width', 'Qty']);
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(within(preview).getByText('old plan').tagName).toBe('DEL');
    expect(within(preview).getByRole('link', { name: 'guide' })).toHaveAttribute('target', '_blank');
    expect(within(preview).getAllByRole('listitem')).toHaveLength(2);
  });

  it('does not render a table when the divider row is missing', () => {
    render(<NotesEditor value={'| a | b |\n| 1 | 2 |'} onSave={() => {}} />);
    expect(within(screen.getByTestId('notes-preview')).queryByRole('table')).not.toBeInTheDocument();
  });
});
