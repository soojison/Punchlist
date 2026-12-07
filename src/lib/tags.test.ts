import {
  matchesTags, normalizeTag, normalizeTags, parseTagInput, tagGroup,
} from './tags';
import { addDays, daysBetween, todayISO } from './date';

describe('tags', () => {
  it('normalizes', () => {
    expect(normalizeTag('  Living Room ')).toBe('#living-room');
    expect(normalizeTag('##Wood')).toBe('#wood');
    expect(normalizeTag('   ')).toBe('');
    expect(normalizeTags(['A', '#a', ''])).toEqual(['#a']);
    expect(parseTagInput('entryway, #Office  woodworking')).toEqual(['#entryway', '#office', '#woodworking']);
  });

  it('groups known tags', () => {
    expect(tagGroup('#kitchen')).toBe('room');
    expect(tagGroup('#electrical')).toBe('trade');
    expect(tagGroup('#returns')).toBe('action');
    expect(tagGroup('#weird')).toBe('other');
  });

  it('matches OR within group, AND across groups', () => {
    const item = ['#kitchen', '#electrical'];
    expect(matchesTags(item, [])).toBe(true);
    expect(matchesTags(item, ['#kitchen', '#office'])).toBe(true);
    expect(matchesTags(item, ['#office'])).toBe(false);
    expect(matchesTags(item, ['#kitchen', '#electrical'])).toBe(true);
    expect(matchesTags(item, ['#kitchen', '#plumbing'])).toBe(false);
    expect(matchesTags([], ['#kitchen'])).toBe(false);
  });
});

describe('tag groups', () => {
  it('files common rooms, including the attic, under Room', () => {
    ['#attic', '#hallway', '#porch'].forEach((t) => expect(tagGroup(t)).toBe('room'));
    expect(tagGroup('#shelf')).toBe('other');
  });
});

describe('date', () => {
  it('computes day math across DST and month boundaries', () => {
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2);
    expect(daysBetween('2026-12-03', '2026-12-01')).toBe(-2);
    expect(addDays('2026-12-03', 30)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('formats local today', () => {
    expect(todayISO(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});
