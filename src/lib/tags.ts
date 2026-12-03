export type TagGroup = 'room' | 'trade' | 'action' | 'other';

const ROOM_TAGS = [
  '#entryway', '#office', '#kitchen', '#bedroom', '#bathroom',
  '#living-room', '#garage', '#outdoor', '#basement', '#laundry',
];
const TRADE_TAGS = [
  '#electrical', '#assembly', '#plumbing', '#woodworking', '#painting',
  '#drywall', '#carpentry', '#hvac',
];
const ACTION_TAGS = ['#errands', '#returns'];

export const TAG_GROUP_LABEL: Record<TagGroup, string> = {
  room: 'Room / Area',
  trade: 'Trade / Type',
  action: 'Action',
  other: 'Other',
};

export const TAG_GROUP_ORDER: TagGroup[] = ['room', 'trade', 'action', 'other'];

export function normalizeTag(raw: string): string {
  const s = raw.trim().toLowerCase().replace(/\s+/g, '-').replace(/^#+/, '');
  return s ? `#${s}` : '';
}

export function normalizeTags(tags: string[]): string[] {
  return Array.from(new Set(tags.map(normalizeTag).filter(Boolean)));
}

/** "entryway, #office  woodworking" -> ['#entryway', '#office', '#woodworking'] */
export function parseTagInput(raw: string): string[] {
  return normalizeTags(raw.split(/[,\s]+/));
}

export function tagGroup(tag: string): TagGroup {
  if (ROOM_TAGS.includes(tag)) return 'room';
  if (TRADE_TAGS.includes(tag)) return 'trade';
  if (ACTION_TAGS.includes(tag)) return 'action';
  return 'other';
}

/**
 * OR within a tag group, AND across groups. No active tags matches everything.
 */
export function matchesTags(itemTags: string[], active: string[]): boolean {
  if (active.length === 0) return true;
  const byGroup = new Map<TagGroup, string[]>();
  active.forEach((tag) => {
    const g = tagGroup(tag);
    byGroup.set(g, [...(byGroup.get(g) ?? []), tag]);
  });
  return Array.from(byGroup.values()).every((tags) => tags.some((t) => itemTags.includes(t)));
}
