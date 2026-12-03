import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AuthModal from './AuthModal';
import { authErrorMessage } from './authErrors';

const setup = (over: Partial<Parameters<typeof AuthModal>[0]> = {}) => {
  const props = {
    onClose: vi.fn(),
    signIn: vi.fn().mockResolvedValue({}),
    signUp: vi.fn().mockResolvedValue({}),
    ...over,
  };
  render(<AuthModal {...props} />);
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: ' me@example.com ' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'hunter22' } });
  return props;
};

describe('AuthModal', () => {
  it('disables both buttons until email and password are filled', () => {
    render(<AuthModal onClose={vi.fn()} signIn={vi.fn()} signUp={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Create account' })).toBeDisabled();
  });

  it('signs in with the trimmed email and closes on success', async () => {
    const p = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(p.onClose).toHaveBeenCalled());
    expect(p.signIn).toHaveBeenCalledWith('me@example.com', 'hunter22');
    expect(p.signUp).not.toHaveBeenCalled();
  });

  it('creates an account from the secondary button', async () => {
    const p = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(p.onClose).toHaveBeenCalled());
    expect(p.signUp).toHaveBeenCalledWith('me@example.com', 'hunter22');
  });

  it('shows a friendly error, stays open, and lets the user retry', async () => {
    const p = setup({ signIn: vi.fn().mockRejectedValue({ code: 'auth/invalid-credential' }) });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password.');
    expect(p.onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });
});

describe('authErrorMessage', () => {
  it('maps known codes, falls back to the message, then a generic text', () => {
    expect(authErrorMessage({ code: 'auth/weak-password' })).toBe('Password must be at least 6 characters.');
    expect(authErrorMessage({ code: 'auth/email-already-in-use' })).toMatch(/already exists/);
    expect(authErrorMessage(new Error('boom'))).toBe('boom');
    expect(authErrorMessage(null)).toMatch(/Something went wrong/);
  });
});
