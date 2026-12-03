let last = 0;

/**
 * A new, always-increasing position key. Based on the clock so tasks created on
 * different devices still land in creation order, and never repeats in a session.
 */
export function nextSortOrder(): number {
  last = Math.max(Date.now(), last + 1);
  return last;
}
