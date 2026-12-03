import type { DistressEntry, Project } from '../types';
import { newId } from '../../lib/id';

export interface ProjectOverrides {
  id?: string;
  title?: string;
  description?: string;
  now?: number;
}

/** Turn a distress entry into an Active project and link both directions. */
export function distressToProject(
  entry: DistressEntry,
  overrides: ProjectOverrides = {},
): { project: Project; distress: DistressEntry } {
  const project: Project = {
    id: overrides.id ?? newId(),
    title: overrides.title?.trim() || entry.title,
    description: overrides.description ?? entry.notes,
    sourceDistressId: entry.id,
    status: 'Active',
    tags: [...entry.tags],
    createdAt: overrides.now ?? Date.now(),
  };
  return {
    project,
    distress: { ...entry, linkedProjectId: project.id, status: 'In Progress' },
  };
}
