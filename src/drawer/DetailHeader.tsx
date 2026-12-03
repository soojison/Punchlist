import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { useDrawerStore } from './useDrawerStore';
import { btnPrimary, btnSecondary, btnDanger } from '../components/ui';

function SavedIndicator() {
  const savedAt = useDrawerStore((s) => s.savedAt);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!savedAt) return undefined;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 1500);
    return () => clearTimeout(t);
  }, [savedAt]);
  return (
    <span role="status" aria-live="polite" className="inline-flex min-w-[4rem] items-center gap-1 text-xs text-slate-500">
      {visible && (
        <>
          <Check size={12} aria-hidden />
          Saved
        </>
      )}
    </span>
  );
}

export interface HeaderAction {
  label: string;
  onClick: () => void;
  tone?: 'primary' | 'secondary' | 'danger';
}

interface Props {
  crumb?: { label: string; onClick: () => void };
  actions?: HeaderAction[];
  onClose: () => void;
}

const TONE = { primary: btnPrimary, secondary: btnSecondary, danger: btnDanger };

export default function DetailHeader({ crumb, actions = [], onClose }: Props) {
  return (
    <header className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3">
      {crumb && (
        <button type="button" onClick={crumb.onClick} className="max-w-[10rem] truncate text-sm text-sky-700 underline" title={crumb.label}>
          {crumb.label}
        </button>
      )}
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <SavedIndicator />
        {actions.map((a) => (
          <button key={a.label} type="button" className={TONE[a.tone ?? 'primary']} onClick={a.onClick}>{a.label}</button>
        ))}
        <button type="button" data-autofocus onClick={onClose} aria-label="Close (Esc)" title="Close (Esc)" className="rounded p-1 hover:bg-slate-100">
          <X size={18} aria-hidden />
        </button>
      </div>
    </header>
  );
}
