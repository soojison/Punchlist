import { useState } from 'react';
import { ActivityList } from '../components/people';
import StatsView from './StatsView';

const TABS = [
  { key: 'log', label: 'Log' },
  { key: 'stats', label: 'Stats' },
] as const;

type TabKey = typeof TABS[number]['key'];

export default function ActivityView() {
  const [tab, setTab] = useState<TabKey>('log');
  return (
    <section aria-labelledby="activity-h" className="space-y-4">
      <h1 id="activity-h" className="text-xl font-semibold">Activity</h1>
      <div role="group" aria-label="Activity sections" className="flex gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === t.key
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'log' ? <ActivityList /> : <StatsView />}
    </section>
  );
}
