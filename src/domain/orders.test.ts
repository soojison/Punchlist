import {
  orderInProject, orderProjectIds, storeLabel, withProject,
} from './orders';

describe('storeLabel', () => {
  it('uses the typed name only for Other', () => {
    expect(storeLabel({ store: 'Other', storeName: ' Costco ' })).toBe('Costco');
    expect(storeLabel({ store: 'Other', storeName: '   ' })).toBe('Other');
    expect(storeLabel({ store: 'Other' })).toBe('Other');
    expect(storeLabel({ store: 'IKEA', storeName: 'Costco' })).toBe('IKEA');
  });
});

describe('order projects', () => {
  it('lists the home project first, de-duplicated', () => {
    expect(orderProjectIds({ projectId: 'a' })).toEqual(['a']);
    expect(orderProjectIds({ projectId: 'a', alsoUsedIn: ['b', 'a', 'b'] })).toEqual(['a', 'b']);
    expect(orderInProject({ projectId: 'a', alsoUsedIn: ['b'] }, 'b')).toBe(true);
    expect(orderInProject({ projectId: 'a' }, 'b')).toBe(false);
  });

  it('treats an order without a project as unassigned', () => {
    expect(orderProjectIds({ projectId: null })).toEqual([]);
    expect(orderInProject({ projectId: null }, null)).toBe(true);
    expect(orderInProject({ projectId: 'a' }, null)).toBe(false);
    expect(orderInProject({ projectId: null }, 'a')).toBe(false);
  });

  it('withProject adopts the first project as home, then shares further ones, without duplicates', () => {
    expect(withProject({ projectId: null }, 'a')).toEqual({ projectId: 'a', alsoUsedIn: [] });
    expect(withProject({ projectId: 'a' }, 'b')).toEqual({ projectId: 'a', alsoUsedIn: ['b'] });
    expect(withProject({ projectId: 'a', alsoUsedIn: ['b'] }, 'b')).toEqual({ projectId: 'a', alsoUsedIn: ['b'] });
    expect(withProject({ projectId: 'a' }, 'a')).toEqual({ projectId: 'a', alsoUsedIn: undefined });
  });
});
