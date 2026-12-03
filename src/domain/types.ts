export type ProjectStatus = 'Active' | 'On Hold' | 'Completed';
export type DistressLevel = 1 | 2 | 3;
export type DistressStatus = 'Logged' | 'In Progress' | 'Resolved';
export type OrderStatus =
  | 'Needed'
  | 'Ordered'
  | 'Shipped'
  | 'Delivered'
  | 'Needs Return'
  | 'Returned';
export type Store =
  | 'Amazon'
  | "Lowe's"
  | 'Home Depot'
  | 'IKEA'
  | 'Target'
  | 'Local Hardware'
  | 'Other';
export type Effort = 'XS' | 'S' | 'M' | 'L';
export type Priority = 'Low' | 'Medium' | 'High' | 'Critical';

/** ISO date string, YYYY-MM-DD. */
export type DateString = string;

export interface ReferenceLink {
  label: string;
  url: string;
}

export interface Subtask {
  id: string;
  text: string;
  done: boolean;
}

/*
 * `updatedAt` (ms) is stamped by the store on every change and drives cloud
 * sync (last write wins). Fields added after v1 are optional so older saved
 * data keeps loading; read them with `?? ''` / `?? []`.
 */
export interface Project {
  id: string;
  title: string;
  description: string;
  sourceDistressId: string | null;
  status: ProjectStatus;
  tags: string[];
  createdAt: number;
  updatedAt?: number;
  /** Markdown scratchpad: dimensions, paint codes, budget. */
  notes?: string;
  referenceLinks?: ReferenceLink[];
}

export interface DistressEntry {
  id: string;
  title: string;
  notes: string;
  distressLevel: DistressLevel;
  tags: string[];
  linkedProjectId: string | null;
  status: DistressStatus;
  createdAt: number;
  updatedAt?: number;
}

export interface OrderItem {
  id: string;
  /**
   * Project the order was placed for, or null while it is not in a project
   * yet. Other projects can share it via `alsoUsedIn`.
   */
  projectId: string | null;
  name: string;
  store: Store;
  /** Free-text store name, used when `store` is 'Other'. */
  storeName?: string;
  /** Extra projects that also use this order (tasks there may wait on it). */
  alsoUsedIn?: string[];
  status: OrderStatus;
  expectedDeliveryDate: DateString | null;
  deliveredDate: DateString | null;
  returnByDate: DateString | null;
  trackingUrl?: string;
  tags: string[];
  updatedAt?: number;
  /** Model numbers, finish, quantity, return condition. */
  notes?: string;
  orderNumber?: string;
  /** Shown when status is Needs Return. */
  returnInstructions?: string;
}

export interface Task {
  id: string;
  projectId: string | null;
  title: string;
  isReturnTask: boolean;
  linkedOrderId: string | null;
  effort: Effort;
  priority: Priority;
  blockedByTaskIds: string[];
  blockedByOrderIds: string[];
  completed: boolean;
  tags: string[];
  updatedAt?: number;
  /** Position within the project (lower first); set when created or moved by the user. */
  sortOrder?: number;
  /** Markdown instructions. */
  notes?: string;
  /** Micro-steps that do not need dependency tracking. */
  subtasks?: Subtask[];
  referenceLinks?: ReferenceLink[];
}
