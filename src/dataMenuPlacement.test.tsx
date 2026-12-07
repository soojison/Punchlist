import { act, fireEvent, render, screen } from '@testing-library/react';
import App from './App';
import { useSession } from './sync/session';

afterEach(() => { act(() => useSession.getState().resetCloud()); });

describe('header menu', () => {
  it('keeps backup and import tools in the ⋯ menu while working without an account', () => {
    render(<App />);
    expect(screen.queryByRole('button', { name: 'Export JSON backup' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByRole('button', { name: 'Export JSON backup' })).toBeInTheDocument();
  });

  it('closes on Escape and on an outside click', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu', { name: 'More' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('menu', { name: 'More' })).not.toBeInTheDocument();
  });

  it('moves the data tools into Manage workspaces once signed in', () => {
    act(() => useSession.getState().setMe({ uid: 'u1', name: 'Sam' }));
    render(<App />);
    expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument();
  });

  it('keeps Quick Add in the header row', () => {
    render(<App />);
    expect(screen.getByRole('button', { name: /Quick Add/ })).toBeInTheDocument();
  });
});
