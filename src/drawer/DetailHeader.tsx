import { useEffect, useState } from 'react';
import { Check, ChevronLeft } from 'lucide-react';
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
  /** Shown beside the back button when there is no crumb. */
  fallback?: string;
  onClose: () => void;
}

const TONE = { primary: btnPrimary, secondary: btnSecondary, danger: btnDanger };

/** Back button and project name, with the autosave indicator on the right. */
export default function DetailHeader({ crumb, fallback = '', onClose }: Props) {
  return (
    <header className="flex items-center gap-2 border-b border-slate-200 px-2 py-2">
      <button
        type="button"
        data-autofocus
        onClick={onClose}
        aria-label="Back"
        title="Back (Esc)"
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
      >
        <ChevronLeft size={24} aria-hidden />
      </button>
      {crumb ? (
        <button type="button" onClick={crumb.onClick} className="min-w-0 flex-1 truncate text-left text-sm font-medium text-sky-700 hover:underline" title={crumb.label}>
          {crumb.label}
        </button>
      ) : (
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-500">{fallback}</span>
      )}
      <SavedIndicator />
    </header>
  );
}

/** Sticky action bar at the bottom of the drawer, easy to reach with a thumb. */
export function DetailFooter({ actions }: { actions: HeaderAction[] }) {
  if (actions.length === 0) return null;
  return (
    <footer className="flex shrink-0 flex-wrap gap-2 border-t border-slate-200 bg-white px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      {actions.map((a) => (
        <button
          key={a.label}
          type="button"
          className={`${TONE[a.tone ?? 'primary']} min-w-[5.5rem] flex-1 whitespace-nowrap px-2 py-2.5`}
          onClick={a.onClick}
        >
          {a.label}
        </button>
      ))}
    </footer>
  );
}
