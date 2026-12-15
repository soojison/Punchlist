import { useEffect, useMemo, useState } from 'react';
import {
  Box, FolderKanban, HeartPulse, History, Layers, Loader2, Package, Plus, Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import TagFilterBar from './components/TagFilterBar';
import QuickAddModal, { type QuickAddInitial } from './components/QuickAddModal';
import Toaster from './components/Toaster';
import Badge, { type BadgeTone } from './components/Badge';
import SyncControl from './sync/SyncControl';
import { useSyncStatus } from './sync/engine';
import ItemDrawer from './drawer/ItemDrawer';
import FocusMode from './focus/FocusMode';
import { useDrawerStore } from './drawer/useDrawerStore';
import ActionQueue from './views/ActionQueue';
import OrdersView from './views/OrdersView';
import DistressLog from './views/DistressLog';
import ProjectMap from './views/ProjectMap';
import ActivityView from './views/ActivityView';
import { btnPrimary } from './components/ui';
import { usePunchlistStore } from './store/usePunchlistStore';
import { getCounts, type OrderFilter } from './store/selectors';
import { todayISO } from './lib/date';

type ViewKey = 'queue' | 'orders' | 'distress' | 'projects' | 'activity';
const NAV: { key: ViewKey; label: string; Icon: LucideIcon }[] = [
  { key: 'queue', label: 'Action Queue', Icon: Zap },
  { key: 'orders', label: 'Orders & Deliveries', Icon: Package },
  { key: 'projects', label: 'Projects & Dependencies', Icon: FolderKanban },
  { key: 'distress', label: 'Distress & Friction Log', Icon: HeartPulse },
  { key: 'activity', label: 'Activity', Icon: History },
];

const BADGE_TONE: Record<ViewKey, BadgeTone> = {
  queue: 'indigo',
  orders: 'amber',
  distress: 'red',
  projects: 'slate',
  activity: 'slate',
};

export default function App() {
  const syncLoading = useSyncStatus((s) => s.loading);
  const [view, setView] = useState<ViewKey>('queue');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [ordersFilter, setOrdersFilter] = useState<OrderFilter>('all');
  const [quickAdd, setQuickAdd] = useState<QuickAddInitial | null>(null);
  const focusTaskId = useDrawerStore((s) => s.focusTaskId);
  const projects = usePunchlistStore((s) => s.projects);
  const distress = usePunchlistStore((s) => s.distress);
  const orders = usePunchlistStore((s) => s.orders);
  const tasks = usePunchlistStore((s) => s.tasks);
  const today = todayISO();
  const counts = useMemo(() => getCounts({
    projects, distress, orders, tasks,
  }, today), [projects, distress, orders, tasks, today]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickAdd((open) => (open ? null : { kind: 'distress' }));
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const openProject = (id: string | null) => {
    setProjectId(id);
    setView('projects');
  };
  // "Open project page" from a project drawer.
  const projectPageRequest = useDrawerStore((s) => s.projectPageRequest);
  useEffect(() => {
    if (!projectPageRequest) return;
    openProject(projectPageRequest);
    useDrawerStore.getState().clearProjectPageRequest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectPageRequest]);
  const viewSitting = () => {
    setOrdersFilter('sitting');
    setView('orders');
  };
  const badgeFor = (key: ViewKey): number | null => {
    if (key === 'queue') return counts.ready;
    if (key === 'orders') return counts.onTheWay;
    if (key === 'distress') return counts.activeDistress;
    if (key === 'projects') return counts.projects;
    return null;
  };
  const dateLabel = new Date().toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });

  return (
    <div className="min-h-screen overflow-x-clip font-sans selection:bg-indigo-100 selection:text-indigo-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm">
              <Layers size={20} aria-hidden />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900">Punchlist</span>
              <p className="hidden truncate text-xs text-slate-500 lg:block">
                {`${dateLabel} · ${counts.ready} ready ${counts.ready === 1 ? 'action' : 'actions'} · ${counts.onTheWay} on the way`}
                {counts.sitting > 0 ? ` · ${counts.sitting} ${counts.sitting === 1 ? 'box' : 'boxes'} sitting around` : ''}
              </p>
            </div>
          </div>
          <div className="ml-auto">
            <SyncControl>
              <button type="button" className={btnPrimary} onClick={() => setQuickAdd({})} aria-keyshortcuts="Control+K Meta+K">
                <Plus size={14} className="mr-1 inline" aria-hidden />
                Quick Add
                <kbd className="ml-2 hidden rounded bg-indigo-800 px-1 text-xs sm:inline">⌘K</kbd>
              </button>
            </SyncControl>
          </div>
        </div>
        <div className="mx-auto max-w-7xl border-t border-slate-100 px-4 sm:px-6 lg:px-8">
        <nav aria-label="Views" className="flex items-center gap-1 overflow-x-auto">
          {NAV.map(({ key, label, Icon }) => {
            const active = view === key;
            const badge = badgeFor(key);
            return (
              <button
                key={key}
                type="button"
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                onClick={() => setView(key)}
                className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition-colors ${active ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-600 hover:text-slate-900'}`}
              >
                <Icon size={16} aria-hidden />
                <span aria-hidden>{label}</span>
                {badge !== null && (
                  <span aria-hidden><Badge tone={BADGE_TONE[key]}>{badge}</Badge></span>
                )}
                {key === 'orders' && counts.sitting > 0 && (
                  <span aria-hidden>
                    <Badge tone="orange" title="Delivered boxes waiting to be installed or used">
                      <Box size={11} aria-hidden />
                      {`${counts.sitting} sitting`}
                    </Badge>
                  </span>
                )}
              </button>
            );
          })}
        </nav>
        </div>
      </header>
      <main className="relative mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8" aria-busy={syncLoading}>
        {syncLoading && (
          <div
            role="status"
            className="absolute inset-0 z-20 flex items-start justify-center bg-white/80 pt-32 backdrop-blur-sm"
          >
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <Loader2 size={18} className="animate-spin" aria-hidden />
              Syncing your latest changes…
            </p>
          </div>
        )}
        <TagFilterBar />
        {view === 'queue' && <ActionQueue onViewSitting={viewSitting} />}
        {view === 'orders' && (
          <OrdersView filter={ordersFilter} onFilter={setOrdersFilter} onAdd={() => setQuickAdd({ kind: 'order' })} />
        )}
        {view === 'distress' && <DistressLog onOpenProject={openProject} />}
        {view === 'projects' && (
          <ProjectMap projectId={projectId} onSelect={setProjectId} onQuickAdd={(kind, id) => setQuickAdd({ kind, projectId: id })} />
        )}
        {view === 'activity' && <ActivityView />}
      </main>
      <ItemDrawer />
      {focusTaskId && <FocusMode key={focusTaskId} id={focusTaskId} />}
      <Toaster />
      {quickAdd && <QuickAddModal initial={quickAdd} onClose={() => setQuickAdd(null)} />}
    </div>
  );
}
