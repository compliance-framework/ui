import { describe, expect, it } from 'vitest';
import { formatAge, formatDateTime, shortId } from '../format';

describe('format', () => {
  const now = Date.parse('2026-01-03T00:00:00Z');

  it('formats ages in s, m, h and days', () => {
    expect(formatAge('2026-01-02T23:59:30Z', now)).toBe('30s ago');
    expect(formatAge('2026-01-02T23:55:00Z', now)).toBe('5m ago');
    expect(formatAge('2026-01-02T00:00:00Z', now)).toBe('24h ago');
    expect(formatAge('2026-01-01T00:00:00Z', now)).toBe('2d ago');
    expect(formatAge('2026-01-04T00:00:00Z', now)).toBe('0s ago');
  });

  it('shows a dash for missing or invalid values', () => {
    expect(formatAge(undefined, now)).toBe('—');
    expect(formatAge('not a date', now)).toBe('—');
    expect(formatDateTime(null)).toBe('—');
    expect(formatDateTime('nope')).toBe('—');
    expect(shortId('')).toBe('—');
    expect(shortId('3c9e0000-1111')).toBe('3c9e0000');
  });
});
