import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import EffectorParamsForm from '../EffectorParamsForm.vue';
import type { Params } from '../params';
import type { EffectorActionParams } from '@/types/effectors';
import { notifyChannel, notifyOwner } from './fixtures';

function mountForm(
  params: EffectorActionParams,
  value: Params = {},
  extra: Record<string, unknown> = {},
) {
  const wrapper = mount(EffectorParamsForm, {
    props: {
      modelValue: value,
      'onUpdate:modelValue': (v: Params) => wrapper.setProps({ modelValue: v }),
      params,
      ...extra,
    },
  });
  return wrapper;
}

const current = (w: ReturnType<typeof mountForm>) =>
  w.props('modelValue') as Params;

const field = (w: ReturnType<typeof mountForm>, path: string) =>
  w.find(`[data-param-path="${path}"]`);

async function open(w: ReturnType<typeof mountForm>) {
  await w.find('[data-test="params-toggle"]').trigger('click');
}

const panel = (w: ReturnType<typeof mountForm>, path: string) =>
  w.find(`[data-test="params-panel-${path}"]`);

async function openPanel(w: ReturnType<typeof mountForm>, path: string) {
  await w.find(`[data-test="params-panel-toggle-${path}"]`).trigger('click');
}

const summary = (w: ReturnType<typeof mountForm>, path: string) =>
  panel(w, path).find('[data-test="params-panel-summary"]').text();

describe('EffectorParamsForm', () => {
  it('is collapsed by default and counts the set values', async () => {
    const w = mountForm(notifyOwner.params!, {
      layout: 'short',
      on: { repeated: { text: 'x' } },
    });
    expect(w.find('[data-test="params-toggle"]').text()).toContain(
      'Customise (2 set)',
    );
    expect(w.find('[data-test="params-body"]').exists()).toBe(false);
    await open(w);
    expect(w.find('[data-test="params-body"]').exists()).toBe(true);
  });

  it('renders each schema type with its default', async () => {
    const w = mountForm(notifyOwner.params!, {}, { expanded: true });
    await openPanel(w, 'on.activated');

    // enum → a dropdown with a "Default (…)" choice.
    const style = field(w, 'on.activated.style').find('select');
    expect(style.findAll('option').map((o) => o.text())).toEqual([
      'Default (neutral)',
      'neutral',
      'good',
      'bad',
      'warning',
    ]);
    expect(field(w, 'layout').find('select').exists()).toBe(true);

    // boolean → a switch showing the default state.
    const labels = field(w, 'show_labels').find('input[type="checkbox"]');
    expect(labels.attributes('role')).toBe('switch');
    expect((labels.element as HTMLInputElement).checked).toBe(true);
    expect(field(w, 'show_labels').text()).toContain('(default)');
    expect(field(w, 'show_labels').text()).toContain(
      "List the subject's labels",
    );

    // integer → a number field with bounds; the default is the placeholder.
    const lines = field(w, 'max_lines').find('input[type="number"]');
    expect(lines.attributes()).toMatchObject({
      min: '1',
      max: '20',
      placeholder: '5',
    });

    // array of enum → a multi-select (one checkbox per option).
    expect(
      field(w, 'mentions')
        .findAll('input[type="checkbox"]')
        .map((i) => (i.element as HTMLInputElement).checked),
    ).toEqual([false, false, true]);

    // template → a text area with the variables listed.
    const title = field(w, 'on.activated.title');
    expect(title.find('textarea').attributes('placeholder')).toBe('{{.Rule}}');
    expect(title.find('[data-test="param-variables"]').text()).toContain(
      '{{.Subject.Title}}',
    );

    // plain string → a text field; its maxLength is checked in characters, not with
    // an HTML maxlength (UTF-16 units).
    const footer = field(w, 'footer').find('input[type="text"]');
    expect(footer.exists()).toBe(true);
    expect(footer.attributes('maxlength')).toBeUndefined();
  });

  it('shows the fields in x-ccf-order, then the others by name', async () => {
    const w = mountForm(notifyOwner.params!, {}, { expanded: true });
    const paths = (p: string) =>
      panel(w, p)
        .findAll('[data-param-path]')
        .map((f) => f.attributes('data-param-path'));
    expect(paths('root')).toEqual([
      'layout',
      'show_labels',
      'footer',
      'max_lines',
      'mentions',
    ]);
    await openPanel(w, 'on.activated');
    await openPanel(w, 'on.cleared');
    expect(paths('on.activated')).toEqual([
      'on.activated.style',
      'on.activated.title',
      'on.activated.text',
    ]);
    expect(paths('on.cleared')).toEqual([
      'on.cleared.resolve',
      'on.cleared.reply',
      'on.cleared.text',
    ]);
  });

  it('shows the top-level fields as Appearance and each transition as a closed panel', () => {
    const w = mountForm(notifyOwner.params!, {}, { expanded: true });
    expect(
      w.findAll('[data-test="params-panel-title"]').map((t) => t.text()),
    ).toEqual([
      'Appearance',
      'When it fires',
      'On each reminder',
      'On the last reminder',
      'When it clears',
      'When an event happens',
    ]);
    // Closed by default, the defaults summarised in the header.
    expect(w.find('[data-test="params-panel-body-on.repeated"]').exists()).toBe(
      false,
    );
    expect(summary(w, 'on.repeated')).toBe('Defaults');
    expect(
      w
        .find('[data-test="params-panel-toggle-on.repeated"]')
        .attributes('aria-expanded'),
    ).toBe('false');
    // The top-level panel is always open.
    expect(field(w, 'layout').exists()).toBe(true);
  });

  it('opens panels that hold values or errors, and summarises them', async () => {
    const w = mountForm(
      notifyOwner.params!,
      { on: { repeated: { reply: true, text: 'Still {{.Rule}}' } } },
      { expanded: true, errors: { 'on.cleared.text': 'bad template' } },
    );
    expect(field(w, 'on.repeated.text').exists()).toBe(true);
    expect(summary(w, 'on.repeated')).toBe('Reply: on · custom text');
    expect(w.find('[data-test="param-error-on.cleared.text"]').text()).toBe(
      'bad template',
    );
    expect(
      panel(w, 'on.cleared').find('[data-test="params-panel-errors"]').text(),
    ).toBe('1 error');
    expect(
      w.find('[data-test="params-panel-body-on.activated"]').exists(),
    ).toBe(false);
    // The user can close an open panel, and the summary follows edits.
    await openPanel(w, 'on.repeated');
    expect(field(w, 'on.repeated.text').exists()).toBe(false);
    await openPanel(w, 'on.activated');
    await field(w, 'on.activated.style').find('select').setValue('bad');
    expect(summary(w, 'on.activated')).toBe('Style: bad');
  });

  it('shows a reply text only while its reply is on, keeping its value', async () => {
    const w = mountForm(
      notifyOwner.params!,
      { on: { repeated: { text: 'x' } } },
      { expanded: true },
    );
    expect(field(w, 'on.repeated.text').exists()).toBe(true);
    await field(w, 'on.repeated.reply').find('input').setValue(false);
    expect(field(w, 'on.repeated.text').exists()).toBe(false);
    expect(current(w)).toEqual({
      on: { repeated: { reply: false, text: 'x' } },
    });
    expect(summary(w, 'on.repeated')).toBe('Reply: off · custom text');
    await field(w, 'on.repeated.reply').find('input').setValue(true);
    expect(field(w, 'on.repeated.text').exists()).toBe(true);
    // The operator's default counts when the rule doesn't set the switch.
    const off = mountForm(
      {
        ...notifyOwner.params!,
        effectiveDefaults: { on: { cleared: { reply: false } } },
      },
      { on: { cleared: { resolve: false } } },
      { expanded: true },
    );
    expect(field(off, 'on.cleared.resolve').exists()).toBe(true);
    expect(field(off, 'on.cleared.text').exists()).toBe(false);
  });

  it('shows only the panels a state rule can have', () => {
    const w = mountForm(
      notifyOwner.params!,
      {},
      { expanded: true, ruleKind: 'state', repeat: '24h' },
    );
    expect(panel(w, 'on.occurred').exists()).toBe(false);
    expect(panel(w, 'on.activated').exists()).toBe(true);
    expect(panel(w, 'on.repeated').exists()).toBe(true);
    expect(
      w
        .find('[data-test="params-panel-toggle-on.repeated"]')
        .attributes('aria-disabled'),
    ).toBe('false');
  });

  it('greys out the repeat panels until Repeat is set', async () => {
    const w = mountForm(
      notifyOwner.params!,
      {},
      { expanded: true, ruleKind: 'state', repeat: '' },
    );
    for (const p of ['on.repeated', 'on.finished']) {
      expect(summary(w, p)).toBe('Set Repeat to use this');
      const toggle = w.find(`[data-test="params-panel-toggle-${p}"]`);
      expect(toggle.attributes('aria-disabled')).toBe('true');
      await toggle.trigger('click');
      expect(w.find(`[data-test="params-panel-body-${p}"]`).exists()).toBe(
        false,
      );
    }
    await w.setProps({ repeat: '1h' });
    expect(summary(w, 'on.repeated')).toBe('Defaults');
    await openPanel(w, 'on.repeated');
    expect(field(w, 'on.repeated.reply').exists()).toBe(true);
  });

  it('shows only the panels an event rule can have, plus any holding values', () => {
    const w = mountForm(
      notifyOwner.params!,
      { on: { cleared: { reply: false } } },
      { expanded: true, ruleKind: 'event' },
    );
    expect(panel(w, 'on.occurred').exists()).toBe(true);
    expect(panel(w, 'on.activated').exists()).toBe(false);
    expect(panel(w, 'on.repeated').exists()).toBe(false);
    // Values a state transition holds stay reachable, to be removed.
    expect(summary(w, 'on.cleared')).toBe(
      'Not used by event triggers · Reply: off',
    );
    expect(field(w, 'on.cleared.reply').exists()).toBe(true);
  });

  it("shows locked fields read-only with the operator's value", () => {
    const w = mountForm(notifyChannel.params!, {}, { expanded: true });
    const layout = field(w, 'layout');
    expect(layout.find('select').exists()).toBe(false);
    expect(layout.find('[data-test="param-locked"]').text()).toContain('short');
    expect(layout.text()).toContain('Locked by the operator');
    // Not locked on the other action.
    const owner = mountForm(notifyOwner.params!, {}, { expanded: true });
    expect(field(owner, 'layout').find('select').exists()).toBe(true);
  });

  it('locks every field with "*"', async () => {
    const w = mountForm(
      { ...notifyOwner.params!, locked: ['*'] },
      {},
      { expanded: true },
    );
    await openPanel(w, 'on.activated');
    expect(w.findAll('[data-test="param-input"]')).toHaveLength(0);
    expect(w.find('[data-test="params-toggle"]').text()).toContain(
      'locked by the operator',
    );
    expect(summary(w, 'on.repeated')).toBe('Locked by the operator');
  });

  it('emits only the changed keys, nested as the schema declares them', async () => {
    const w = mountForm(notifyOwner.params!, {}, { expanded: true });
    await openPanel(w, 'on.activated');
    await openPanel(w, 'on.repeated');
    await field(w, 'on.activated.style').find('select').setValue('bad');
    expect(current(w)).toEqual({ on: { activated: { style: 'bad' } } });

    await field(w, 'on.repeated.text')
      .find('textarea')
      .setValue('Still {{.Rule}}');
    await field(w, 'show_labels').find('input').setValue(false);
    await field(w, 'max_lines').find('input').setValue('7');
    await field(w, 'mentions')
      .find('[data-test="param-option-here"]')
      .setValue(true);
    expect(current(w)).toEqual({
      show_labels: false,
      max_lines: 7,
      mentions: ['here', 'owner'],
      on: {
        activated: { style: 'bad' },
        repeated: { text: 'Still {{.Rule}}' },
      },
    });
    expect(w.find('[data-test="params-toggle"]').text()).toContain('(5 set)');
  });

  it('resets a field to its default by removing the key', async () => {
    const w = mountForm(
      notifyOwner.params!,
      { layout: 'short', on: { repeated: { text: 'x' } } },
      { expanded: true },
    );
    await w.find('[data-test="param-reset-layout"]').trigger('click');
    expect(current(w)).toEqual({ on: { repeated: { text: 'x' } } });
    // Removing the last value under `on` drops the empty parents too.
    await w.find('[data-test="param-reset-on.repeated.text"]').trigger('click');
    expect(current(w)).toEqual({});
    // Emptying a text field or picking "Default" also resets.
    await openPanel(w, 'on.activated');
    const title = () => field(w, 'on.activated.title').find('textarea');
    await title().setValue('T');
    expect(current(w)).toEqual({ on: { activated: { title: 'T' } } });
    await title().setValue('');
    expect(current(w)).toEqual({});
    await field(w, 'layout').find('select').setValue('short');
    await field(w, 'layout').find('select').setValue('');
    expect(current(w)).toEqual({});
  });

  it('inserts a template variable', async () => {
    const w = mountForm(notifyOwner.params!, {}, { expanded: true });
    await openPanel(w, 'on.activated');
    const btn = field(w, 'on.activated.title')
      .findAll('[data-test="param-variables"] button')
      .find((b) => b.text() === '{{.Subject.Title}}');
    await btn!.trigger('click');
    expect(current(w)).toEqual({
      on: { activated: { title: '{{.Subject.Title}}' } },
    });
  });

  it('flags out-of-range values and shows server errors, opening itself', async () => {
    const w = mountForm(
      notifyOwner.params!,
      { max_lines: 50 },
      { expanded: true },
    );
    expect(w.find('[data-test="param-error-max_lines"]').text()).toBe(
      'Must be at most 20.',
    );
    const closed = mountForm(
      notifyOwner.params!,
      {},
      {
        errors: {
          'on.activated.style':
            '"purple" is not one of neutral, good, bad, warning',
          bogus: 'unknown parameter',
        },
      },
    );
    expect(closed.find('[data-test="params-body"]').exists()).toBe(true);
    expect(
      closed.find('[data-test="param-error-on.activated.style"]').text(),
    ).toContain('not one of');
    expect(closed.find('[data-test="params-orphan-error"]').text()).toBe(
      'bogus: unknown parameter',
    );
  });

  it('lists an error on a hidden field with the others, to remove it', async () => {
    const w = mountForm(
      notifyOwner.params!,
      { on: { repeated: { reply: false, text: 'x' } } },
      { expanded: true, errors: { 'on.repeated.text': 'bad template' } },
    );
    expect(field(w, 'on.repeated.text').exists()).toBe(false);
    expect(w.find('[data-test="params-orphan-error"]').text()).toContain(
      'on.repeated.text: bad template',
    );
    await w
      .find('[data-test="params-orphan-remove-on.repeated.text"]')
      .trigger('click');
    expect(current(w)).toEqual({ on: { repeated: { reply: false } } });
  });

  it('renders nothing for an action without parameters', () => {
    const w = mountForm({ schema: null });
    expect(w.find('[data-test="params-form"]').exists()).toBe(false);
  });

  // A saved rule action whose params stopped matching (the operator locked a field, the
  // plugin dropped one) is degraded until they're fixed: the form must let the user remove
  // them, or the action can never be saved again.
  it('removes a value the operator has since locked', async () => {
    const w = mountForm(
      notifyChannel.params!,
      { layout: 'detailed', show_labels: false },
      { expanded: true },
    );
    const layout = field(w, 'layout');
    expect(layout.find('[data-test="param-locked"]').exists()).toBe(true);
    expect(layout.find('[data-test="param-error-layout"]').text()).toContain(
      'Locked by the operator',
    );
    await w.find('[data-test="param-reset-layout"]').trigger('click');
    expect(current(w)).toEqual({ show_labels: false });
  });

  it('removes values the schema no longer declares', async () => {
    const w = mountForm(
      notifyOwner.params!,
      // `style` moved under on.activated: a value at the old place is unknown.
      { bogus: 1, style: 'bad', on: { gone: { text: 'x' } }, layout: 'short' },
      { expanded: true },
    );
    await w.find('[data-test="params-orphan-remove-bogus"]').trigger('click');
    await w.find('[data-test="params-orphan-remove-style"]').trigger('click');
    await w
      .find('[data-test="params-orphan-remove-on.gone.text"]')
      .trigger('click');
    expect(current(w)).toEqual({ layout: 'short' });
  });

  it('shows values set on an action that takes no parameters, to remove them', async () => {
    const w = mountForm({ schema: null }, { layout: 'short' });
    expect(w.find('[data-test="params-form"]').exists()).toBe(true);
    await open(w);
    expect(w.find('[data-test="params-orphan-error"]').text()).toContain(
      'takes no parameters',
    );
    await w.find('[data-test="params-orphan-remove-layout"]').trigger('click');
    expect(current(w)).toEqual({});
  });

  it("drops a parameter's server error once it is set or reset", async () => {
    const w = mountForm(
      notifyOwner.params!,
      { footer: 'x' },
      { errors: { footer: 'server says no', max_lines: 'also no' } },
    );
    expect(w.find('[data-test="param-error-footer"]').text()).toBe(
      'server says no',
    );
    await field(w, 'footer').find('input').setValue('y');
    expect(w.find('[data-test="param-error-footer"]').exists()).toBe(false);
    expect(w.find('[data-test="param-error-max_lines"]').text()).toBe(
      'also no',
    );
    // A new response brings errors back.
    await w.setProps({ errors: { footer: 'again' } });
    expect(w.find('[data-test="param-error-footer"]').text()).toBe('again');
  });
});
