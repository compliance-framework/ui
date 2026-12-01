import { describe, expect, it } from 'vitest';
import { countSet, getPath, paramLeaves, setPath, unsetPath } from '../params';

describe('params helpers', () => {
  it('sets and unsets dotted paths without mutating', () => {
    const base = { style: 'bad' };
    const next = setPath(base, 'on.repeated.text', 'x');
    expect(base).toEqual({ style: 'bad' });
    expect(next).toEqual({ style: 'bad', on: { repeated: { text: 'x' } } });
    expect(getPath(next, 'on.repeated.text')).toBe('x');
    expect(getPath(next, 'on.cleared.text')).toBeUndefined();
    const two = setPath(next, 'on.repeated.reply', false);
    expect(unsetPath(two, 'on.repeated.text')).toEqual({
      style: 'bad',
      on: { repeated: { reply: false } },
    });
    expect(unsetPath(next, 'on.repeated.text')).toEqual({ style: 'bad' });
    expect(unsetPath(next, 'missing.path')).toBe(next);
  });

  it('lists set values as leaves and counts them', () => {
    const p = {
      mentions: ['here'],
      on: { repeated: { text: 'x' } },
      empty: {},
    };
    expect(paramLeaves(p)).toEqual([
      { path: 'mentions', value: ['here'] },
      { path: 'on.repeated.text', value: 'x' },
    ]);
    expect(countSet(p)).toBe(2);
    expect(countSet(undefined)).toBe(0);
  });
});
