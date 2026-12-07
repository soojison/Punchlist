import { useMemo, useState, type FormEvent } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import Modal from './Modal';
import { usePunchlistStore } from '../store/usePunchlistStore';
import { getTagUsage } from '../store/selectors';
import { deleteTagWithConfirm } from '../lib/deleteWithConfirm';
import {
  normalizeTag, tagGroup, TAG_GROUP_ORDER, TAG_ROW_LABEL, type TagGroup,
} from '../lib/tags';
import { btnPrimary, btnSecondary, inputCls } from './ui';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function usageText(u: { tasks: number; orders: number; projects: number; distress: number }) {
  const parts = [
    u.projects && plural(u.projects, 'project'),
    u.tasks && plural(u.tasks, 'task'),
    u.orders && plural(u.orders, 'order'),
    u.distress && plural(u.distress, 'friction entry'),
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : 'unused';
}

/** Every tag in use, with how much carries it; rename (or merge into another tag) and remove. */
export default function TagManager({ onClose }: { onClose: () => void }) {
  const projects = usePunchlistStore((s) => s.projects);
  const distress = usePunchlistStore((s) => s.distress);
  const orders = usePunchlistStore((s) => s.orders);
  const tasks = usePunchlistStore((s) => s.tasks);
  const renameTag = usePunchlistStore((s) => s.renameTag);
  const setTagGroup = usePunchlistStore((s) => s.setTagGroup);
  const categories = usePunchlistStore((s) => s.tagCategories);
  const usage = useMemo(() => getTagUsage({
    projects, distress, orders, tasks,
  // `categories` is read so the list regroups when a category changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [projects, distress, orders, tasks, categories]);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const startRename = (tag: string) => { setEditing(tag); setDraft(tag); };
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (editing && normalizeTag(draft)) renameTag(editing, draft);
    setEditing(null);
  };
  const target = normalizeTag(draft);
  const merges = editing !== null && target !== editing && usage.some((u) => u.tag === target);

  return (
    <Modal title="Manage tags" onClose={onClose}>
      {usage.length === 0 && <p className="text-sm text-slate-500">No tags yet.</p>}
      <ul aria-label="Tags" className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto">
        {usage.map((u) => (
          <li key={u.tag} className="py-2">
            {editing === u.tag ? (
              <form onSubmit={save} className="space-y-1.5">
                <div className="flex gap-2">
                  <input aria-label={`New name for ${u.tag}`} className={inputCls} value={draft} onChange={(e) => setDraft(e.target.value)} />
                  <button type="submit" className={btnPrimary} disabled={!target}>Save</button>
                  <button type="button" className={btnSecondary} onClick={() => setEditing(null)}>Cancel</button>
                </div>
                {merges && <p className="text-xs text-amber-700">{`${target} already exists, so these will merge into it.`}</p>}
              </form>
            ) : (
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <span className="text-sm font-medium text-slate-800">{u.tag}</span>
                  <span className="ml-2 text-xs text-slate-500">{usageText(u)}</span>
                </div>
                <select
                  aria-label={`Category for ${u.tag}`}
                  className="rounded-md border border-slate-200 bg-white px-1.5 py-1 text-xs text-slate-700"
                  value={tagGroup(u.tag)}
                  onChange={(e) => setTagGroup(u.tag, e.target.value as TagGroup)}
                >
                  {TAG_GROUP_ORDER.map((g) => <option key={g} value={g}>{TAG_ROW_LABEL[g]}</option>)}
                </select>
                <button type="button" aria-label={`Rename ${u.tag}`} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" onClick={() => startRename(u.tag)}>
                  <Pencil size={14} aria-hidden />
                </button>
                <button type="button" aria-label={`Remove ${u.tag}`} className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-700" onClick={() => deleteTagWithConfirm(u.tag)}>
                  <Trash2 size={14} aria-hidden />
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  );
}
