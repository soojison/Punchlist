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
  | 'Wayfair'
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

/** Who touched a record. Values are user ids (see `Person`); absent for data made while signed out. */
export interface Attributed {
  createdBy?: string;
  updatedBy?: string;
}

/** A member of the shared workspace. */
export interface Person {
  uid: string;
  name: string;
  email?: string;
}

export type ActivityKind = 'created' | 'deleted' | 'completed' | 'reopened' | 'status' | 'assigned';
export type EntityType = 'task' | 'order' | 'project' | 'distress';

/** A category (Room, Work, Action, Item) someone chose for a tag, overriding the built-in guess. */
export interface TagCategory {
  /** The tag, URL-encoded so it is a valid document id. */
  id: string;
  tag: string;
  group: 'room' | 'trade' | 'action' | 'other';
  updatedAt?: number;
}

/** One line of the activity log, written automatically whenever a record changes. */
export interface ActivityEvent {
  id: string;
  /** ms timestamp. */
  at: number;
  /** User id of whoever did it; null when signed out. */
  by: string | null;
  /** Name at the time, so the log still reads well if the member list changes. */
  byName: string | null;
  kind: ActivityKind;
  entityType: EntityType;
  entityId: string;
  entityTitle: string;
  /** New status, or the assignee's name for `assigned`. */
  detail?: string;
  updatedAt?: number;
}

/*
 * `updatedAt` (ms) is stamped by the store on every change and drives cloud
 * sync (last write wins). Fields added after v1 are optional so older saved
 * data keeps loading; read them with `?? ''` / `?? []`.
 */
export interface Project extends Attributed {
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

export interface DistressEntry extends Attributed {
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

export interface OrderItem extends Attributed {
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
  createdAt?: number;
  /** User id of whoever is responsible for buying/returning it. */
  assigneeId?: string | null;
  /** Model numbers, finish, quantity, return condition. */
  notes?: string;
  orderNumber?: string;
  /** Shown when status is Needs Return. */
  returnInstructions?: string;
}

export interface Task extends Attributed {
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
  /** Being worked on over several days: counts as started, so its parts are not "sitting". */
  inProgress?: boolean;
  /** Day work started; drives the "In progress Xd" label. Cleared when paused, parked or completed. */
  inProgressSince?: DateString;
  /** First day work ever started. Write-once: survives pause, restart and completion, for stats. */
  startedAt?: DateString;
  /** Set aside on purpose (can't or won't start yet); stays out of the queue until unparked. */
  parked?: boolean;
  /** When or why to unpark, e.g. "when it is warmer" or "needs a second person". */
  parkedNote?: string;
  /** Optional date on which a parked task returns to the queue by itself. */
  parkedUntil?: DateString | null;
  completedBy?: string;
  completedAt?: number;
  /** User id of whoever is responsible for it; absent = unassigned. */
  assigneeId?: string | null;
  tags: string[];
  updatedAt?: number;
  createdAt?: number;
  /** Position within the project (lower first); set when created or moved by the user. */
  sortOrder?: number;
  /** Markdown instructions. */
  notes?: string;
  /** Micro-steps that do not need dependency tracking. */
  subtasks?: Subtask[];
  referenceLinks?: ReferenceLink[];
}
