import { useMemo } from 'react';
import { usePunchlistStore } from '../store/usePunchlistStore';
import { getTaskStats, type Average } from '../domain/stats';
import { todayISO } from '../lib/date';
import { card } from '../components/ui';

const formatDays = ({ days }: Average) => {
  if (days === null) return '—';
  const rounded = Math.round(days * 10) / 10;
  return `${rounded} ${rounded === 1 ? 'day' : 'days'}`;
};

const basis = ({ count }: Average) => (count === 0 ? 'No data yet' : `${count} ${count === 1 ? 'task' : 'tasks'}`);

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className={card}>
      <dt className="text-xs font-semibold text-slate-500">{label}</dt>
      <dd className="mt-1 text-2xl font-bold text-slate-900">{value}</dd>
      <dd className="mt-0.5 text-xs text-slate-500">{note}</dd>
    </div>
  );
}

export default function StatsView() {
  const tasks = usePunchlistStore((s) => s.tasks);
  const orders = usePunchlistStore((s) => s.orders);
  const today = todayISO();
  const stats = useMemo(() => getTaskStats(tasks, orders, today), [tasks, orders, today]);

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat label="Avg wait (delivery → start)" value={formatDays(stats.wait)} note={basis(stats.wait)} />
        <Stat label="Avg work (start → done)" value={formatDays(stats.work)} note={basis(stats.work)} />
        <Stat label="Avg total (delivery → done)" value={formatDays(stats.total)} note={basis(stats.total)} />
      </dl>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Stat label="Completed, last 7 days" value={String(stats.completedWeek)} note="tasks" />
        <Stat label="Completed, last 30 days" value={String(stats.completedMonth)} note="tasks" />
      </dl>
      <p className="text-xs text-slate-500">
        Start dates are recorded from the first time you press Start working, so older tasks are left out of wait and work averages.
      </p>
    </div>
  );
}
