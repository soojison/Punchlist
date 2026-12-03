import { render, screen } from '@testing-library/react';
import Modal from './Modal';

describe('Modal', () => {
  it('renders under <body>, not inside its parent, so a blurred sticky header cannot clip it', () => {
    render(
      <header data-testid="host" className="backdrop-blur-md">
        <Modal title="Workspaces" onClose={() => {}}>content</Modal>
      </header>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Workspaces' });
    expect(screen.getByTestId('host')).not.toContainElement(dialog);
    expect(document.body).toContainElement(dialog);
  });
});
