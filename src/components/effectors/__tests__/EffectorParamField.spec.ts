import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import EffectorParamField from '../EffectorParamField.vue';
import type { ParamSchema } from '@/types/effectors';

function mountField(
  schema: ParamSchema,
  props: Record<string, unknown> = {},
  fieldKey = 'field_key',
) {
  return mount(EffectorParamField, {
    props: { path: `on.activated.${fieldKey}`, fieldKey, schema, ...props },
  });
}

const input = (w: ReturnType<typeof mountField>) =>
  w.find('[data-test="param-input"]');

describe('EffectorParamField', () => {
  it('labels the field by title, else by its humanized key', () => {
    expect(mountField({ type: 'string', title: 'Title' }).text()).toContain(
      'Title',
    );
    expect(mountField({ type: 'string' }, {}, 'show_labels').text()).toContain(
      'Show labels',
    );
  });

  it('picks an enum value or goes back to the default', async () => {
    const w = mountField(
      { type: 'string', enum: ['short', 'detailed'] },
      { defaultValue: 'detailed' },
    );
    // The default is listed once, as "Default (…)".
    expect(
      input(w)
        .findAll('option')
        .map((o) => o.text()),
    ).toEqual(['Default (detailed)', 'short']);
    await input(w).setValue('short');
    expect(w.emitted('set')).toEqual([['short']]);
    await input(w).setValue('');
    expect(w.emitted('reset')).toHaveLength(1);
  });

  it('shows a toggle at its default until set', async () => {
    const w = mountField({ type: 'boolean' }, { defaultValue: true });
    expect(w.text()).toContain('On');
    expect(w.text()).toContain('(default)');
    await input(w).setValue(false);
    expect(w.emitted('set')).toEqual([[false]]);
    await w.setProps({ value: false });
    expect(w.text()).not.toContain('(default)');
    expect(w.find('[data-test="param-set"]').exists()).toBe(true);
  });

  it('sets integers as numbers and resets an empty one', async () => {
    const w = mountField(
      { type: 'integer', minimum: 1, maximum: 20 },
      { defaultValue: 5 },
    );
    expect(input(w).attributes('placeholder')).toBe('5');
    await input(w).setValue('7');
    expect(w.emitted('set')).toEqual([[7]]);
    await input(w).setValue('');
    expect(w.emitted('reset')).toHaveLength(1);
  });

  it('toggles multi-select options in the schema order', async () => {
    const w = mountField(
      { type: 'array', items: { type: 'string', enum: ['here', 'owner'] } },
      { defaultValue: ['owner'] },
    );
    expect(
      (w.find('[data-test="param-option-owner"]').element as HTMLInputElement)
        .checked,
    ).toBe(true);
    await w.find('[data-test="param-option-here"]').setValue(true);
    expect(w.emitted('set')).toEqual([[['here', 'owner']]]);
  });

  it('edits a template and inserts its variables', async () => {
    const w = mountField(
      {
        type: 'string',
        format: 'template',
        'x-ccf-variables': [{ name: '.Rule', description: "The rule's name" }],
      },
      { value: 'Rule: ', defaultValue: '{{.Rule}}' },
    );
    expect(input(w).element.tagName).toBe('TEXTAREA');
    expect(w.find('[data-test="param-variables"]').text()).toContain(
      "{{.Rule}} — The rule's name",
    );
    await w.find('[data-test="param-variables"] button').trigger('click');
    expect(w.emitted('set')?.[0]).toEqual(['Rule: {{.Rule}}']);
    await input(w).setValue('');
    expect(w.emitted('reset')).toHaveLength(1);
  });

  it('edits plain text and shows its error', async () => {
    const w = mountField(
      { type: 'string', maxLength: 10 },
      { error: 'At most 10 characters.' },
    );
    // No HTML maxlength: it counts UTF-16 units, the API counts characters.
    expect(input(w).attributes('maxlength')).toBeUndefined();
    await input(w).setValue('footer');
    expect(w.emitted('set')).toEqual([['footer']]);
    expect(
      w.find('[data-test="param-error-on.activated.field_key"]').text(),
    ).toBe('At most 10 characters.');
  });

  it("shows a locked field's operator value read-only", async () => {
    const w = mountField(
      { type: 'string', enum: ['short', 'detailed'] },
      { locked: true, defaultValue: 'short' },
    );
    expect(w.find('[data-test="param-locked"]').text()).toContain('short');
    expect(input(w).exists()).toBe(false);
    expect(
      w.find('[data-test="param-reset-on.activated.field_key"]').exists(),
    ).toBe(false);
    // A value the rule set before the operator locked it can only be removed.
    await w.setProps({ value: 'detailed' });
    const remove = w.find('[data-test="param-reset-on.activated.field_key"]');
    expect(remove.text()).toBe("Remove the effect's value");
    await remove.trigger('click');
    expect(w.emitted('reset')).toHaveLength(1);
  });

  it("says when a field can't be edited here", () => {
    const w = mountField({ type: 'array', items: { type: 'string' } });
    expect(w.text()).toContain("can't be edited here");
  });

  it('still lists the default value when the effect sets it explicitly', () => {
    const w = mountField(
      { type: 'string', enum: ['short', 'detailed'] },
      { defaultValue: 'detailed', value: 'detailed' },
    );
    expect(
      input(w)
        .findAll('option')
        .map((o) => o.text()),
    ).toEqual(['Default (detailed)', 'short', 'detailed']);
    expect((input(w).element as HTMLSelectElement).value).toBe('detailed');
  });

  it('keeps the "set" badge out of the label', () => {
    const w = mountField(
      { type: 'string', title: 'Footer' },
      { value: 'custom' },
    );
    expect(w.find('[data-test="param-set"]').exists()).toBe(true);
    const label = w.find('label');
    expect(label.text()).toBe('Footer');
    expect(label.attributes('for')).toBe(input(w).attributes('id'));
  });

  it('names a switch by its title only', () => {
    const w = mountField(
      { type: 'boolean', title: 'Show labels' },
      { value: true, defaultValue: false },
    );
    const labelledBy = input(w).attributes('aria-labelledby');
    expect(labelledBy).toBeTruthy();
    expect(w.find(`[id="${labelledBy}"]`).text()).toBe('Show labels');
  });
});
