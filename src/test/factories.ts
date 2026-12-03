import type {
  DistressEntry, OrderItem, Project, Task,
} from '../domain/types';
import type { ScoreContext } from '../domain/engine/scoring';

export const TODAY = '2026-12-03';

export const makeTask = (over: Partial<Task> = {}): Task => ({
  id: 't1',
  projectId: 'p1',
  title: 'Task',
  isReturnTask: false,
  linkedOrderId: null,
  effort: 'L',
  priority: 'Low',
  blockedByTaskIds: [],
  blockedByOrderIds: [],
  completed: false,
  tags: [],
  ...over,
});

export const makeOrder = (over: Partial<OrderItem> = {}): OrderItem => ({
  id: 'o1',
  projectId: 'p1',
  name: 'Anchors',
  store: 'Amazon',
  status: 'Ordered',
  expectedDeliveryDate: null,
  deliveredDate: null,
  returnByDate: null,
  tags: [],
  ...over,
});

export const makeProject = (over: Partial<Project> = {}): Project => ({
  id: 'p1',
  title: 'Project',
  description: '',
  sourceDistressId: null,
  status: 'Active',
  tags: [],
  createdAt: 1,
  ...over,
});

export const makeDistress = (over: Partial<DistressEntry> = {}): DistressEntry => ({
  id: 'd1',
  title: 'Draft',
  notes: '',
  distressLevel: 2,
  tags: [],
  linkedProjectId: null,
  status: 'Logged',
  createdAt: 1,
  ...over,
});

export const makeCtx = (over: Partial<ScoreContext> = {}): ScoreContext => ({
  tasks: [],
  orders: [],
  projects: [makeProject()],
  distress: [],
  today: TODAY,
  ...over,
});
