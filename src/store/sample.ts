import type { AppData } from './usePunchlistStore';
import type { DateString, Task } from '../domain/types';
import { addDays } from '../lib/date';
import { newId } from '../lib/id';
import { nextSortOrder } from '../lib/sortOrder';

/** Fresh-id demo data (appended, never replaces existing records). */
export function buildSampleData(today: DateString): AppData {
  const distressId = newId();
  const projectId = newId();
  const bench = newId();
  const anchors = newId();
  const hooks = newId();
  const patch = newId();
  const paint = newId();
  const mount = newId();
  const bagTask = newId();
  const now = Date.now();

  const task = (over: Partial<Task> & Pick<Task, 'id' | 'title'>): Task => ({
    projectId,
    isReturnTask: false,
    linkedOrderId: null,
    effort: 'S',
    priority: 'Medium',
    blockedByTaskIds: [],
    blockedByOrderIds: [],
    completed: false,
    tags: ['#entryway'],
    sortOrder: nextSortOrder(),
    ...over,
  });

  return {
    distress: [{
      id: distressId,
      title: 'Entryway is a pile of shoes and bags',
      notes: 'Nowhere to put anything when I walk in.',
      distressLevel: 3,
      tags: ['#entryway'],
      linkedProjectId: projectId,
      status: 'In Progress',
      createdAt: now,
    }, {
      id: newId(),
      title: 'Cold draft from living room window seal',
      notes: '',
      distressLevel: 2,
      tags: ['#living-room'],
      linkedProjectId: null,
      status: 'Logged',
      createdAt: now - 1,
    }],
    projects: [{
      id: projectId,
      title: 'Entryway Drop-Zone Overhaul',
      description: 'Bench, hooks, and a repainted wall.',
      sourceDistressId: distressId,
      status: 'Active',
      tags: ['#entryway'],
      createdAt: now,
    }],
    orders: [
      {
        id: bench, projectId, name: 'IKEA Shoe Bench', store: 'IKEA', status: 'Delivered',
        expectedDeliveryDate: addDays(today, -5), deliveredDate: addDays(today, -4),
        returnByDate: null, tags: ['#assembly'],
      },
      {
        id: anchors, projectId, name: 'Drywall anchors', store: 'Amazon', status: 'Shipped',
        expectedDeliveryDate: addDays(today, 2), deliveredDate: null, returnByDate: null, tags: [],
      },
      {
        id: hooks, projectId, name: 'Brass wall hooks', store: "Lowe's", status: 'Needed',
        expectedDeliveryDate: null, deliveredDate: null, returnByDate: null, tags: [],
      },
    ],
    tasks: [
      task({
        id: patch, title: 'Patch drywall holes', effort: 'S', priority: 'High', tags: ['#entryway', '#drywall'],
      }),
      task({
        id: paint, title: 'Paint the wall', effort: 'M', blockedByTaskIds: [patch], tags: ['#entryway', '#painting'],
      }),
      task({
        id: bagTask, title: 'Assemble shoe bench', effort: 'M', blockedByOrderIds: [bench], tags: ['#entryway', '#assembly'],
      }),
      task({
        id: mount, title: 'Mount hooks', effort: 'S', priority: 'High', blockedByTaskIds: [paint], blockedByOrderIds: [anchors, hooks],
      }),
    ],
  };
}
