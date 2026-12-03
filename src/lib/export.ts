import type { AppData } from '../store/usePunchlistStore';
import { orderProjectIds, storeLabel } from '../domain/orders';

const ARRAY_KEYS = ['projects', 'distress', 'orders', 'tasks'] as const;

export function exportJSON(data: AppData): string {
  return JSON.stringify({ app: 'punchlist', version: 1, ...data }, null, 2);
}

/** Parse and shape-check an exported file; throws a readable Error on bad input. */
export function parseImport(text: string): AppData {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('File is not valid JSON.');
  }
  if (typeof raw !== 'object' || raw === null) throw new Error('Unexpected file contents.');
  const obj = raw as Record<string, unknown>;
  const out = {} as Record<string, unknown[]>;
  ARRAY_KEYS.forEach((k) => {
    if (!Array.isArray(obj[k])) throw new Error(`Missing "${k}" list.`);
    out[k] = obj[k] as unknown[];
  });
  const hasIds = ARRAY_KEYS.every((k) => out[k].every((x) => typeof x === 'object' && x !== null && typeof (x as { id?: unknown }).id === 'string'));
  if (!hasIds) throw new Error('Every record needs an id.');
  return out as unknown as AppData;
}

const csvCell = (v: unknown): string => {
  const s = Array.isArray(v) ? v.join(' ') : String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function toCSV(header: string[], rows: unknown[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
}

export function ordersCSV(data: AppData): string {
  const name = (id: string | null) => data.projects.find((p) => p.id === id)?.title ?? '';
  return toCSV(
    ['project', 'name', 'store', 'status', 'expectedDeliveryDate', 'deliveredDate', 'returnByDate', 'trackingUrl', 'tags'],
    data.orders.map((o) => [orderProjectIds(o).map(name).join('; '), o.name, storeLabel(o), o.status, o.expectedDeliveryDate, o.deliveredDate, o.returnByDate, o.trackingUrl, o.tags]),
  );
}

export function tasksCSV(data: AppData): string {
  const name = (id: string | null) => data.projects.find((p) => p.id === id)?.title ?? '';
  return toCSV(
    ['project', 'title', 'effort', 'priority', 'completed', 'isReturnTask', 'tags'],
    data.tasks.map((t) => [name(t.projectId), t.title, t.effort, t.priority, t.completed, t.isReturnTask, t.tags]),
  );
}

export function downloadText(filename: string, text: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
