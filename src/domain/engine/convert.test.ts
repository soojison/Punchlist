import { distressToProject } from './convert';
import { makeDistress } from '../../test/factories';

describe('distressToProject', () => {
  it('links both directions and copies tags', () => {
    const entry = makeDistress({ title: 'Draft', notes: 'cold', tags: ['#kitchen'] });
    const { project, distress } = distressToProject(entry, { id: 'p9', now: 5 });
    expect(project).toMatchObject({
      id: 'p9', title: 'Draft', description: 'cold', sourceDistressId: 'd1',
      status: 'Active', tags: ['#kitchen'], createdAt: 5,
    });
    expect(distress).toMatchObject({ linkedProjectId: 'p9', status: 'In Progress' });
  });

  it('uses override title/description, ignoring blank titles', () => {
    const entry = makeDistress({ title: 'Draft' });
    expect(distressToProject(entry, { title: 'Seal windows', description: 'x' }).project)
      .toMatchObject({ title: 'Seal windows', description: 'x' });
    expect(distressToProject(entry, { title: '   ' }).project.title).toBe('Draft');
  });

  it('does not mutate the input entry or share tag arrays', () => {
    const entry = makeDistress({ tags: ['#a'] });
    const { project } = distressToProject(entry);
    project.tags.push('#b');
    expect(entry.tags).toEqual(['#a']);
    expect(entry.linkedProjectId).toBeNull();
  });
});
