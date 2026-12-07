import { useState, type FormEvent, type ReactNode } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ExternalLink, Plus, X } from 'lucide-react';
import useAutosave from './useAutosave';
import { useDrawerStore } from './useDrawerStore';
import { safeUrl } from '../lib/links';
import { toggleMarkdownCheckbox } from '../lib/markdown';
import { normalizeTag } from '../lib/tags';
import type { ReferenceLink } from '../domain/types';
import { btnSecondary, inputCls } from '../components/ui';

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="space-y-2 border-t border-slate-200 pt-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Prop({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-500">{label}</span>
      {children}
    </label>
  );
}

/** Immediate-save control: runs the update, then flashes "Saved". */
export function saved<T extends unknown[]>(fn: (...args: T) => void) {
  return (...args: T) => {
    fn(...args);
    useDrawerStore.getState().markSaved();
  };
}

interface TextFieldProps {
  value: string;
  onSave: (v: string) => void;
  label: string;
  className?: string;
  multiline?: boolean;
  /** Visible lines when multiline. */
  rows?: number;
  placeholder?: string;
  type?: string;
}

/** Text input/textarea that autosaves (debounced + on blur). */
export function TextField({
  value, onSave, label, className = inputCls, multiline, placeholder, type = 'text', rows = 3,
}: TextFieldProps) {
  const f = useAutosave(value, onSave);
  const common = {
    'aria-label': label,
    value: f.value,
    placeholder,
    className,
    onBlur: f.onBlur,
  };
  return multiline
    ? <textarea {...common} rows={rows} onChange={(e) => f.onChange(e.target.value)} />
    : <input {...common} type={type} onChange={(e) => f.onChange(e.target.value)} />;
}

export function NotesEditor({ value, onSave, label = 'Notes' }: { value: string; onSave: (v: string) => void; label?: string }) {
  const f = useAutosave(value, onSave);
  const [mode, setMode] = useState<'edit' | 'preview'>(value.trim() ? 'preview' : 'edit');
  let checkbox = 0;

  return (
    <div className="space-y-2">
      <div role="tablist" aria-label={`${label} mode`} className="flex gap-1 text-sm">
        {(['edit', 'preview'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => { if (m === 'preview') f.onBlur(); setMode(m); }}
            className={`rounded px-2 py-0.5 ${mode === m ? 'bg-slate-200 font-medium' : 'text-slate-600 hover:bg-slate-100'}`}
          >
            {m === 'edit' ? 'Edit' : 'Preview'}
          </button>
        ))}
      </div>
      {mode === 'edit' ? (
        <textarea
          aria-label={label}
          className={`${inputCls} min-h-[8rem] font-mono`}
          value={f.value}
          onChange={(e) => f.onChange(e.target.value)}
          onBlur={f.onBlur}
          placeholder="Markdown: **bold**, - bullets, - [ ] checkboxes, # headings, | tables |"
        />
      ) : (
        <div className="md text-sm" data-testid="notes-preview">
          {f.value.trim() ? (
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
                      aria-label={`Checklist item ${index + 1}`}
                      checked={Boolean(checked)}
                      onChange={() => { f.onChange(toggleMarkdownCheckbox(f.value, index)); f.onBlur(); }}
                    />
                  );
                },
              }}
            >
              {f.value}
            </Markdown>
          ) : <p className="text-slate-500">Nothing here yet.</p>}
        </div>
      )}
    </div>
  );
}

export function LinksEditor({ links, onChange }: { links: ReferenceLink[]; onChange: (l: ReferenceLink[]) => void }) {
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');

  const add = (e: FormEvent) => {
    e.preventDefault();
    const safe = safeUrl(url);
    if (!safe) {
      setError('Enter a valid http(s) link.');
      return;
    }
    onChange([...links, { label: label.trim() || new URL(safe).hostname, url: safe }]);
    setLabel('');
    setUrl('');
    setError('');
  };

  return (
    <div className="space-y-2">
      <ul className="space-y-1">
        {links.map((l, i) => (
          // eslint-disable-next-line react/no-array-index-key
          <li key={`${l.url}-${i}`} className="flex items-center gap-2 text-sm">
            <ExternalLink size={14} aria-hidden className="shrink-0 text-slate-500" />
            <a href={safeUrl(l.url) ?? undefined} target="_blank" rel="noreferrer noopener" className="truncate text-sky-700 underline">{l.label}</a>
            <button type="button" aria-label={`Remove link ${l.label}`} onClick={() => onChange(links.filter((_, idx) => idx !== i))} className="ml-auto p-1 text-slate-400 hover:text-red-700">
              <X size={14} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="flex flex-wrap gap-2">
        <input aria-label="Link label" className={`${inputCls} w-32`} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label" />
        <input aria-label="Link URL" className={`${inputCls} min-w-[10rem] flex-1`} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
        <button type="submit" className={btnSecondary}>
          <Plus size={14} className="mr-1 inline" aria-hidden />
          Add Link
        </button>
      </form>
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </div>
  );
}

export function TagEditor({ tags, onChange }: { tags: string[]; onChange: (t: string[]) => void }) {
  const [draft, setDraft] = useState('');
  const add = (e: FormEvent) => {
    e.preventDefault();
    const tag = normalizeTag(draft);
    if (tag && !tags.includes(tag)) onChange([...tags, tag]);
    setDraft('');
  };
  return (
    <div className="flex flex-wrap items-center gap-1">
      {tags.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
          {t}
          <button type="button" aria-label={`Remove tag ${t}`} onClick={() => onChange(tags.filter((x) => x !== t))}>
            <X size={12} aria-hidden />
          </button>
        </span>
      ))}
      <form onSubmit={add} className="flex gap-1">
        <input aria-label="Add tag" className={`${inputCls} w-28 py-0.5`} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="+ Add tag" />
      </form>
    </div>
  );
}
