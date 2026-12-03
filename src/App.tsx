import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import TagFilterBar from './components/TagFilterBar';
import QuickAddModal from './components/QuickAddModal';
import DataMenu from './components/DataMenu';
import SyncControl from './sync/SyncControl';
import ItemDrawer from './drawer/ItemDrawer';
import ActionQueue from './views/ActionQueue';
import OrdersView from './views/OrdersView';
import DistressLog from './views/DistressLog';
import ProjectMap from './views/ProjectMap';
import ActivityView from './views/ActivityView';
import { btnPrimary } from './components/ui';

type ViewKey = 'queue' | 'orders' | 'distress' | 'projects' | 'activity';

const NAV: { key: ViewKey; label: string }[] = [
  { key: 'queue', label: 'Do right now' },
  { key: 'orders', label: 'Stuff I ordered' },
  { key: 'distress', label: "What's bugging me" },
  { key: 'projects', label: 'Projects' },
  { key: 'activity', label: 'Activity' },
];

export default function App() {
  const [view, setView] = useState<ViewKey>('queue');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [quickAdd, setQuickAdd] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickAdd((open) => !open);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const openProject = (id: string | null) => {
    setProjectId(id);
    setView('projects');
  };

  return (
    <div className="min-h-screen">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3">
          <span className="text-lg font-bold text-amber-800">Punchlist</span>
          <nav aria-label="Views" className="order-3 flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto">
            {NAV.map((n) => (
              <button
                key={n.key}
                type="button"
                aria-current={view === n.key ? 'page' : undefined}
                onClick={() => setView(n.key)}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm ${view === n.key ? 'bg-amber-100 font-medium text-amber-900' : 'text-stone-700 hover:bg-stone-100'}`}
              >
                {n.label}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <button type="button" className={btnPrimary} onClick={() => setQuickAdd(true)} aria-keyshortcuts="Control+K Meta+K">
              <Plus size={14} className="mr-1 inline" aria-hidden />
              Quick add
              <kbd className="ml-2 hidden rounded bg-amber-800 px-1 text-xs sm:inline">⌘K</kbd>
            </button>
            <SyncControl />
            <DataMenu />
          </div>
        </div>
        <TagFilterBar />
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        {view === 'queue' && <ActionQueue />}
        {view === 'orders' && <OrdersView />}
        {view === 'distress' && <DistressLog onOpenProject={openProject} />}
        {view === 'activity' && <ActivityView />}
        {view === 'projects' && <ProjectMap projectId={projectId} onSelect={setProjectId} />}
      </main>

      <ItemDrawer />
      {quickAdd && <QuickAddModal onClose={() => setQuickAdd(false)} />}
    </div>
  );
}
