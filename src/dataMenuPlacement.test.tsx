import { act, render, screen } from '@testing-library/react';
import App from './App';
import { useSession } from './sync/session';

afterEach(() => { act(() => useSession.getState().resetCloud()); });

describe('Data menu placement', () => {
  it('stays in the header while working without an account', () => {
    render(<App />);
    expect(screen.getByText('Data', { selector: 'summary' })).toBeInTheDocument();
  });

  it('moves into Manage workspaces once signed in', () => {
    act(() => useSession.getState().setMe({ uid: 'u1', name: 'Sam' }));
    render(<App />);
    expect(screen.queryByText('Data', { selector: 'summary' })).not.toBeInTheDocument();
  });
});
