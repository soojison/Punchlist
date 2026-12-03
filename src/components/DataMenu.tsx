import { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { selectData, usePunchlistStore } from '../store/usePunchlistStore';
import {
  downloadText, exportJSON, ordersCSV, parseImport, tasksCSV,
} from '../lib/export';
import { btnDanger, btnSecondary } from './ui';
import { clearAllWithConfirm } from '../lib/deleteWithConfirm';

export default function DataMenu() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const importData = usePunchlistStore((s) => s.importData);
  const loadSample = usePunchlistStore((s) => s.loadSample);

  const data = () => selectData(usePunchlistStore.getState());

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed = parseImport(await file.text());
      // eslint-disable-next-line no-alert
      if (!window.confirm('Importing replaces everything currently in Punchlist. Continue?')) return;
      importData(parsed);
      setMessage('Imported.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <details className="relative">
      <summary className={`${btnSecondary} cursor-pointer list-none`}>Data</summary>
      <div className="absolute right-0 z-40 mt-1 w-56 space-y-1 rounded-lg border border-stone-200 bg-white p-2 shadow-lg">
        <button type="button" className={`${btnSecondary} flex w-full items-center gap-2`} onClick={() => downloadText('punchlist-backup.json', exportJSON(data()), 'application/json')}>
          <Download size={14} aria-hidden />
          Export JSON backup
        </button>
        <button type="button" className={`${btnSecondary} flex w-full items-center gap-2`} onClick={() => downloadText('punchlist-orders.csv', ordersCSV(data()), 'text/csv')}>
          <Download size={14} aria-hidden />
          Orders CSV
        </button>
        <button type="button" className={`${btnSecondary} flex w-full items-center gap-2`} onClick={() => downloadText('punchlist-tasks.csv', tasksCSV(data()), 'text/csv')}>
          <Download size={14} aria-hidden />
          Tasks CSV
        </button>
        <button type="button" className={`${btnSecondary} flex w-full items-center gap-2`} onClick={() => fileRef.current?.click()}>
          <Upload size={14} aria-hidden />
          Import JSON…
        </button>
        <button type="button" className={`${btnSecondary} w-full`} onClick={() => { loadSample(); setMessage('Sample data added.'); }}>
          Load sample data
        </button>
        <button type="button" className={`${btnDanger} w-full`} onClick={() => { if (clearAllWithConfirm()) setMessage('Everything deleted.'); }}>
          Delete all data…
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" aria-label="Import JSON file" onChange={(e) => onFile(e.target.files?.[0])} />
        {message && <p role="status" className="px-1 text-xs text-stone-600">{message}</p>}
      </div>
    </details>
  );
}
