import { useEffect } from 'react';
import { CheckCircle2, Sparkles, Unlock, X } from 'lucide-react';
import { useToast, type ToastKind } from './toast';

export const TOAST_MS = 5000;

const STYLE: Record<ToastKind, string> = {
  success: 'border-slate-700 bg-slate-900 text-white',
  unlock: 'border-emerald-700 bg-emerald-950 text-white',
  celebrate: 'border-indigo-700 bg-indigo-950 text-white',
};

function ToastIcon({ kind }: { kind: ToastKind }) {
  if (kind === 'unlock') return <Unlock size={20} className="text-emerald-400" aria-hidden />;
  if (kind === 'celebrate') return <Sparkles size={20} className="text-amber-400" aria-hidden />;
  return <CheckCircle2 size={20} className="text-sky-400" aria-hidden />;
}

/** Bottom-right notification for completed tasks, deliveries and finished projects. */
export default function Toaster() {
  const toast = useToast((s) => s.toast);
  const dismiss = useToast((s) => s.dismiss);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(dismiss, TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast, dismiss]);

  if (!toast) return null;
  return (
    <div className="fixed bottom-5 right-5 z-[60] max-w-md">
      <div role="status" className={`flex items-start gap-3 rounded-xl border p-4 shadow-lg ${STYLE[toast.kind]}`}>
        <div className="mt-0.5"><ToastIcon kind={toast.kind} /></div>
        <div className="flex-1 text-sm">
          <p className="font-semibold">{toast.title}</p>
          {toast.subtitle && <p className="mt-0.5 text-xs text-slate-300">{toast.subtitle}</p>}
        </div>
        <button type="button" onClick={dismiss} aria-label="Dismiss" className="text-slate-400 hover:text-white">
          <X size={16} aria-hidden />
        </button>
      </div>
    </div>
  );
}
