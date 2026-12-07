import { emptyData, usePunchlistStore } from '../store/usePunchlistStore';
import { localDataAction } from './workspaceLogic';

const TAG_KEY = 'punchlist:localWorkspace';

const readTag = (): string | null => {
  try { return localStorage.getItem(TAG_KEY); } catch { return null; }
};
const writeTag = (wid: string) => {
  try { localStorage.setItem(TAG_KEY, wid); } catch { /* storage unavailable */ }
};

/**
 * Get this browser's local data ready for `wid`. Call it after the previous
 * workspace's sync has stopped and before the new one starts; clearing while the
 * old sync is live would push deletes to the old workspace.
 */
export function prepareLocalData(wid: string): void {
  const action = localDataAction(readTag(), wid);
  if (action === 'discard') usePunchlistStore.setState({ ...emptyData(), activity: [], tagCategories: [] });
  writeTag(wid);
}
