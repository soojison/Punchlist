import { btnSecondary } from './ui';
import DataTools from './DataTools';

/** Header dropdown for working without an account; signed-in users find these tools under Manage workspaces. */
export default function DataMenu() {
  return (
    <details className="relative">
      <summary className={`${btnSecondary} cursor-pointer list-none`}>Data</summary>
      <div className="absolute right-0 z-40 mt-1 w-56 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
        <DataTools />
      </div>
    </details>
  );
}
