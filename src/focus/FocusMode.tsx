import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  CheckCircle2, Circle, ChevronLeft, ExternalLink, Package, Pause, Play,
} from 'lucide-react';
import useFocusTrap from '../components/useFocusTrap';
import Badge from '../components/Badge';
import { completeTaskWithToast } from '../lib/actions';
import { safeUrl } from '../lib/links';
import { toggleMarkdownCheckbox } from '../lib/markdown';
import { useDrawerStore } from '../drawer/useDrawerStore';
import { usePunchlistStore } from '../store/usePunchlistStore';

/** Keep the screen awake while hands are busy; silently skipped where unsupported. */
function useWakeLock() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    let cancelled = false;
    try {
      const api = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
      api?.request('screen').then((l) => {
        if (cancelled) l.release().catch(() => {});
        else lock = l;
      }).catch(() => {});
    } catch { /* not supported */ }
    return () => {
      cancelled = true;
      lock?.release().catch(() => {});
    };
  }, []);
}

/**
 * Full-screen, glove-friendly view of one task: big wrapping checklist rows,
 * notes, links and the parts it needs, with large Done / Pause buttons.
 */
export default function FocusMode({ id }: { id: string }) {
  const task = usePunchlistStore((s) => s.tasks.find((t) => t.id === id));
  const orders = usePunchlistStore((s) => s.orders);
  const project = usePunchlistStore((s) => s.projects.find((p) => p.id === task?.projectId));
  const updateTask = usePunchlistStore((s) => s.updateTask);
  const toggleTask = usePunchlistStore((s) => s.toggleTask);
  const close = useDrawerStore((s) => s.closeFocus);
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, close, '[data-autofocus]');
  useWakeLock();

  useEffect(() => { if (!task) close(); }, [task, close]);
  if (!task) return null;

  const subtasks = task.subtasks ?? [];
  const doneCount = subtasks.filter((s) => s.done).length;
  const parts = orders.filter((o) => task.blockedByOrderIds.includes(o.id));
  const links = (task.referenceLinks ?? []).map((l) => ({ ...l, href: safeUrl(l.url) })).filter((l) => l.href);
  let checkbox = 0;

  const toggleSub = (sid: string) => updateTask(id, {
    subtasks: subtasks.map((s) => (s.id === sid ? { ...s, done: !s.done } : s)),
  });

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label="Focus mode"
      className="fixed inset-0 z-[60] flex flex-col bg-white"
    >
      <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
        <button
          type="button"
          data-autofocus
          onClick={close}
          className="inline-flex min-h-[3rem] items-center gap-1 rounded-xl bg-slate-100 px-4 text-base font-semibold text-slate-800 hover:bg-slate-200"
        >
          <ChevronLeft size={22} aria-hidden />
          Exit
        </button>
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-500">{project?.title ?? 'No project'}</span>
        {task.inProgress && <Badge tone="sky">In progress</Badge>}
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto max-w-2xl space-y-8">
          <h1 className={`text-3xl font-bold leading-tight ${task.completed ? 'text-slate-400 line-through' : 'text-slate-900'}`}>{task.title}</h1>

          {parts.length > 0 && (
            <section aria-label="Parts needed" className="space-y-2">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">You will need</h2>
              <ul className="space-y-1.5">
                {parts.map((o) => (
                  <li key={o.id} className="flex items-center gap-2 text-lg text-slate-800">
                    <Package size={18} className="shrink-0 text-slate-400" aria-hidden />
                    <span className="min-w-0 break-words">{o.name}</span>
                    <Badge tone={o.status === 'Delivered' ? 'emerald' : 'amber'}>{o.status}</Badge>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {subtasks.length > 0 && (
            <section aria-label="Checklist" className="space-y-3">
              <div className="flex items-baseline justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">Checklist</h2>
                <span className="text-sm font-semibold text-slate-600">{`${doneCount} of ${subtasks.length} done`}</span>
              </div>
              <ul className="space-y-2.5">
                {subtasks.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={s.done}
                      onClick={() => toggleSub(s.id)}
                      className={`flex w-full items-center gap-4 rounded-2xl border-2 px-4 py-3 text-left text-xl leading-snug transition-colors ${s.done ? 'border-emerald-200 bg-emerald-50 text-slate-500 line-through' : 'border-slate-200 bg-white text-slate-900 hover:border-indigo-300 active:bg-indigo-50'}`}
                    >
                      {s.done
                        ? <CheckCircle2 size={32} className="shrink-0 text-emerald-600" aria-hidden />
                        : <Circle size={32} className="shrink-0 text-slate-300" aria-hidden />}
                      <span className="min-w-0 break-words">{s.text}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {task.notes?.trim() && (
            <section aria-label="Notes" className="space-y-2">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">Notes</h2>
              <div className="md text-lg leading-relaxed" data-testid="focus-notes">
                <Markdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noreferrer noopener" />,
                    input: ({ node: _node, type, checked }) => {
                      if (type !== 'checkbox') return null;
                      const index = checkbox;
                      checkbox += 1;
                      return (
                        <input
                          type="checkbox"
                          className="mr-2 h-6 w-6 align-middle accent-indigo-600"
                          aria-label={`Notes checklist item ${index + 1}`}
                          checked={Boolean(checked)}
                          onChange={() => updateTask(id, { notes: toggleMarkdownCheckbox(task.notes ?? '', index) })}
                        />
                      );
                    },
                  }}
                >
                  {task.notes}
                </Markdown>
              </div>
            </section>
          )}

          {links.length > 0 && (
            <section aria-label="Links" className="space-y-2">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">Links</h2>
              <ul className="space-y-2">
                {links.map((l) => (
                  <li key={l.url}>
                    <a
                      href={l.href as string}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="flex min-h-[3.5rem] items-center gap-2 rounded-2xl bg-slate-100 px-4 text-lg font-medium text-indigo-700 hover:bg-slate-200"
                    >
                      <ExternalLink size={20} aria-hidden />
                      <span className="min-w-0 break-words">{l.label || l.url}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      <footer className="flex gap-3 border-t border-slate-200 bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {task.completed ? (
          <button type="button" onClick={() => toggleTask(id)} className="min-h-[4rem] flex-1 rounded-2xl bg-slate-100 text-xl font-bold text-slate-800 hover:bg-slate-200">
            Reopen
          </button>
        ) : (
          <>
            <button
              type="button"
              aria-pressed={!!task.inProgress}
              onClick={() => updateTask(id, { inProgress: !task.inProgress })}
              className="inline-flex min-h-[4rem] flex-1 items-center justify-center gap-2 rounded-2xl bg-sky-100 text-xl font-bold text-sky-900 hover:bg-sky-200"
            >
              {task.inProgress ? <Pause size={24} aria-hidden /> : <Play size={24} aria-hidden />}
              {task.inProgress ? 'Pause' : 'Start working'}
            </button>
            <button
              type="button"
              onClick={() => { completeTaskWithToast(id); close(); }}
              className="inline-flex min-h-[4rem] flex-[2] items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-xl font-bold text-white hover:bg-emerald-700"
            >
              <CheckCircle2 size={26} aria-hidden />
              Mark done
            </button>
          </>
        )}
      </footer>
    </div>,
    document.body,
  );
}
