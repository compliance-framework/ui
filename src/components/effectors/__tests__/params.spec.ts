import { describe, expect, it } from 'vitest';
import {
  checkParamValue,
  checkParams,
  countSet,
  defaultFor,
  getPath,
  isLocked,
  isFieldShown,
  orderedProperties,
  panelFields,
  panelSummary,
  panelUse,
  paramLeaves,
  paramPanels,
  pruneParams,
  setPath,
  unsetPath,
} from '../params';
import { notifyChannel, notifyOwner, slackParamsSchema } from './fixtures';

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

  it('treats a locked parent or "*" as locking its children', () => {
    expect(isLocked(['layout'], 'layout')).toBe(true);
    expect(isLocked(['on'], 'on.repeated.text')).toBe(true);
    expect(isLocked(['on.rep'], 'on.repeated.text')).toBe(false);
    expect(isLocked(['*'], 'style')).toBe(true);
    expect(isLocked([], 'style')).toBe(false);
    expect(isLocked(null, 'style')).toBe(false);
  });

  it("takes the operator's default, else the schema's", () => {
    expect(defaultFor(notifyChannel.params, 'layout')).toBe('short');
    expect(defaultFor(notifyOwner.params, 'layout')).toBe('detailed');
    expect(defaultFor({ schema: slackParamsSchema }, 'on.repeated.text')).toBe(
      'Reminder {{.RepeatCount}}',
    );
  });

  it('checks values and drops what another action cannot take', () => {
    const params = {
      layout: 'detailed',
      bogus: 1,
      on: { activated: { style: 'purple' }, repeated: { text: 'x' } },
    };
    expect(checkParams(notifyChannel.params, params)).toEqual({
      layout: 'Locked by the operator.',
      'on.activated.style': 'Must be one of neutral, good, bad, warning.',
      bogus: 'Unknown parameter.',
    });
    expect(pruneParams(notifyChannel.params, params)).toEqual({
      on: { activated: { style: 'purple' }, repeated: { text: 'x' } },
    });
    expect(pruneParams(undefined, params)).toEqual({});
  });

  it('counts maxLength in characters, as the API does', () => {
    const schema = { type: 'string', maxLength: 3 };
    // Each emoji is one character but two UTF-16 units.
    expect(checkParamValue(schema, '😀😀😀')).toBeUndefined();
    expect(checkParamValue(schema, '😀😀😀😀')).toBe('At most 3 characters.');
    expect(checkParamValue({ type: 'string' }, '😀'.repeat(4096))).toBe(
      undefined,
    );
    expect(checkParamValue({ type: 'string' }, 'x'.repeat(4097))).toBe(
      'At most 4096 characters.',
    );
  });

  it('orders properties by x-ccf-order, then the others by name', () => {
    expect(orderedProperties(slackParamsSchema).map(([k]) => k)).toEqual([
      'layout',
      'show_labels',
      'on',
      'footer',
      'max_lines',
      'mentions',
    ]);
    // Unknown and repeated names in the order are ignored.
    expect(
      orderedProperties({
        properties: { b: {}, a: {}, c: {} },
        'x-ccf-order': ['c', 'nope', 'c'],
      }).map(([k]) => k),
    ).toEqual(['c', 'a', 'b']);
    // Without an order, `on` falls back to the lifecycle order.
    expect(
      orderedProperties(
        { properties: { occurred: {}, cleared: {}, activated: {}, zz: {} } },
        ['activated', 'repeated', 'finished', 'cleared', 'occurred'],
      ).map(([k]) => k),
    ).toEqual(['activated', 'cleared', 'occurred', 'zz']);
  });

  it('lays out the top-level fields, then one panel per transition', () => {
    const panels = paramPanels(slackParamsSchema);
    expect(panels.map((p) => [p.path, p.title, p.transition])).toEqual([
      ['', 'Appearance', undefined],
      ['on.activated', 'When it fires', 'activated'],
      ['on.repeated', 'On each reminder', 'repeated'],
      // No title in the schema: the transition's label.
      ['on.finished', 'On the last reminder', 'finished'],
      ['on.cleared', 'When it clears', 'cleared'],
      ['on.occurred', 'When an event happens', 'occurred'],
    ]);
    expect(panelFields(panels[0]).map((f) => f.path)).toEqual([
      'layout',
      'show_labels',
      'footer',
      'max_lines',
      'mentions',
    ]);
    expect(panelFields(panels[1]).map((f) => f.key)).toEqual([
      'style',
      'title',
      'text',
    ]);
    // Switches before their text.
    expect(panelFields(panels[2]).map((f) => f.key)).toEqual(['reply', 'text']);
    expect(panelFields(panels[4]).map((f) => f.key)).toEqual([
      'resolve',
      'reply',
      'text',
    ]);
    // A schema without `on` is one untitled panel.
    const flat = paramPanels({
      type: 'object',
      properties: { b: { type: 'string' }, a: { type: 'boolean' } },
    });
    expect(flat.map((p) => [p.path, p.title])).toEqual([['', '']]);
    expect(panelFields(flat[0]).map((f) => f.key)).toEqual(['a', 'b']);
  });

  it('shows a dependent field only while its toggle is on', () => {
    const [, , repeated] = paramPanels(slackParamsSchema);
    const text = panelFields(repeated).find((f) => f.key === 'text')!;
    const reply = panelFields(repeated).find((f) => f.key === 'reply')!;
    const p = notifyOwner.params;
    expect(isFieldShown(p, {}, text)).toBe(true); // default on
    expect(isFieldShown(p, { on: { repeated: { reply: false } } }, text)).toBe(
      false,
    );
    expect(isFieldShown(p, { on: { repeated: { reply: true } } }, text)).toBe(
      true,
    );
    // The operator's default counts when the rule doesn't set it.
    const off = {
      ...p,
      effectiveDefaults: { on: { repeated: { reply: false } } },
    };
    expect(isFieldShown(off, {}, text)).toBe(false);
    expect(isFieldShown(p, {}, reply)).toBe(true);
  });

  it('decides which panels can happen for the rule', () => {
    const panels = Object.fromEntries(
      paramPanels(slackParamsSchema).map((p) => [p.transition ?? 'root', p]),
    );
    const uses = (ctx: Parameters<typeof panelUse>[1]) =>
      Object.fromEntries(
        Object.entries(panels).map(([k, p]) => [k, panelUse(p, ctx)]),
      );
    expect(uses({ ruleKind: 'state', repeat: '24h' })).toEqual({
      root: 'active',
      activated: 'active',
      repeated: 'active',
      finished: 'active',
      cleared: 'active',
      occurred: 'unused',
    });
    expect(uses({ ruleKind: 'state', repeat: ' ' })).toMatchObject({
      repeated: 'needs-repeat',
      finished: 'needs-repeat',
    });
    expect(uses({ ruleKind: 'event', repeat: '' })).toEqual({
      root: 'active',
      activated: 'unused',
      repeated: 'unused',
      finished: 'unused',
      cleared: 'unused',
      occurred: 'active',
    });
    // Unknown kind and repeat: everything applies.
    expect(new Set(Object.values(uses({})))).toEqual(new Set(['active']));
  });

  it('summarises what a panel sets', () => {
    const panels = Object.fromEntries(
      paramPanels(slackParamsSchema).map((p) => [p.transition ?? 'root', p]),
    );
    const p = notifyOwner.params;
    expect(panelSummary(panels.repeated, p, {})).toBe('Defaults');
    expect(
      panelSummary(panels.repeated, p, {
        on: { repeated: { reply: true, text: 'x' } },
      }),
    ).toBe('Reply: on · custom text');
    expect(
      panelSummary(panels.activated, p, {
        on: { activated: { style: 'bad', title: 'T' } },
      }),
    ).toBe('Style: bad · custom title');
    expect(panelSummary(panels.root, p, { mentions: [], max_lines: 3 })).toBe(
      'Max lines: 3 · Mentions: none',
    );
    expect(
      panelSummary(panels.cleared, { ...p, locked: ['on.cleared'] }, {}),
    ).toBe('Locked by the operator');
  });

  it('shows a field while its sibling enum has a value (name=value)', () => {
    const schema = {
      type: 'object',
      properties: {
        layout: { type: 'string', enum: ['short', 'detailed'] },
        footer: { type: 'string', 'x-ccf-depends-on': 'layout=detailed' },
      },
    };
    const footer = panelFields(paramPanels(schema)[0]).find(
      (f) => f.key === 'footer',
    )!;
    const p = { schema, effectiveDefaults: { layout: 'short' } };
    expect(isFieldShown(p, {}, footer)).toBe(false);
    expect(isFieldShown(p, { layout: 'detailed' }, footer)).toBe(true);
    expect(
      isFieldShown(
        { schema, effectiveDefaults: { layout: 'detailed' } },
        {},
        footer,
      ),
    ).toBe(true);
  });
});
