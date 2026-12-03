import type { OrderItem, Store } from './types';

/** Store to show: the typed-in name when the store is "Other". */
export function storeLabel(o: { store: Store; storeName?: string }): string {
  const custom = o.storeName?.trim();
  return o.store === 'Other' && custom ? custom : o.store;
}

type WithProjects = Pick<OrderItem, 'projectId' | 'alsoUsedIn'>;

/**
 * Every project that uses this order: the one it was placed for, then shared
 * ones. Empty when the order is not in a project yet.
 */
export function orderProjectIds(o: WithProjects): string[] {
  const ids = [o.projectId, ...(o.alsoUsedIn ?? [])].filter((id): id is string => Boolean(id));
  return Array.from(new Set(ids));
}

/** `null` asks "is this order unassigned?". */
export function orderInProject(o: WithProjects, projectId: string | null): boolean {
  const ids = orderProjectIds(o);
  return projectId === null ? ids.length === 0 : ids.includes(projectId);
}

/** Put an order in one more project; an unassigned order adopts it as its home project. */
export function withProject(o: WithProjects, projectId: string): Pick<OrderItem, 'projectId' | 'alsoUsedIn'> {
  if (orderProjectIds(o).includes(projectId)) return { projectId: o.projectId, alsoUsedIn: o.alsoUsedIn };
  if (o.projectId === null) return { projectId, alsoUsedIn: o.alsoUsedIn ?? [] };
  return { projectId: o.projectId, alsoUsedIn: [...(o.alsoUsedIn ?? []), projectId] };
}
