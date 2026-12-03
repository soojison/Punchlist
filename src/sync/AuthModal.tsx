import { useState, type FormEvent } from 'react';
import Modal from '../components/Modal';
import { Field } from '../components/forms';
import { btnPrimary, btnSecondary, inputCls } from '../components/ui';
import { authErrorMessage } from './authErrors';

interface Props {
  onClose: () => void;
  signIn: (email: string, password: string) => Promise<unknown>;
  signUp: (email: string, password: string) => Promise<unknown>;
}

export default function AuthModal({ onClose, signIn, signUp }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (action: Props['signIn']) => {
    setError('');
    setBusy(true);
    try {
      await action(email.trim(), password);
      onClose();
    } catch (err) {
      setError(authErrorMessage(err));
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(signIn);
  };

  return (
    <Modal title="Sign in to sync" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Email">
          <input type="email" autoComplete="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        <Field label="Password">
          <input type="password" autoComplete="current-password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={btnSecondary} disabled={busy || !email || !password} onClick={() => run(signUp)}>Create account</button>
          <button type="submit" className={btnPrimary} disabled={busy || !email || !password}>Sign in</button>
        </div>
      </form>
    </Modal>
  );
}
