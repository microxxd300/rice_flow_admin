import { describe, expect, it } from 'vitest';
import { activityParams, hasFilters, NO_FILTERS, ACTIVITY_LIMIT } from './activityFilters';

describe('activityParams', () => {
  it('sends the filters the page has set, trimmed, with the row limit', () => {
    expect(activityParams({ q: '  maria ', role: 'farmer', status: 'failed' })).toEqual({
      q: 'maria', role: 'farmer', module: '', status: 'failed',
      date_from: '', date_to: '', limit: ACTIVITY_LIMIT,
    });
  });

  it('swaps dates picked in the wrong order', () => {
    const p = activityParams({ date_from: '2026-12-12', date_to: '2026-12-01' });
    expect([p.date_from, p.date_to]).toEqual(['2026-12-01', '2026-12-12']);
  });
});

describe('hasFilters', () => {
  it('is false for a clean page and true once anything is set', () => {
    expect(hasFilters(NO_FILTERS)).toBe(false);
    expect(hasFilters({ q: '   ' })).toBe(false);
    expect(hasFilters({ module: 'Farms' })).toBe(true);
  });
});
