import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import RuleList from '../RuleList.vue';
import type { Rule } from '@/types/effectors';

const rule: Rule = {
  id: 'r1',
  name: 'Repos keep branch protection',
  description: 'desc',
  enabled: true,
  trigger: { source: 'evidence', when: 'true' },
  actions: [
    {
      id: 'a1',
      effector: { agent: 'ag', action: 'x' },
      target: { identity: 'x:y' },
      status: 'degraded',
      createdAt: '',
      updatedAt: '',
    },
  ],
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-02T00:00:00Z',
};

const stubs = {
  RouterLink: { props: ['to'], template: '<a><slot /></a>' },
  RouterLinkButton: { props: ['to'], template: '<a><slot /></a>' },
};

describe('RuleList', () => {
  it('lists rules with source, actions and degraded count', () => {
    const wrapper = mount(RuleList, {
      props: { rules: [rule], canUpdate: true, canDelete: true },
      global: { stubs },
    });
    const row = wrapper.find('[data-test="rule-row"]');
    expect(row.text()).toContain('Repos keep branch protection');
    expect(row.text()).toContain('evidence');
    expect(row.text()).toContain('1 degraded');
  });

  it('emits toggle and delete', async () => {
    const wrapper = mount(RuleList, {
      props: { rules: [rule], canUpdate: true, canDelete: true },
      global: { stubs },
    });
    await wrapper.find('[data-test="rule-enabled"]').setValue(false);
    expect(wrapper.emitted('toggle')?.[0]).toEqual([rule, false]);
    await wrapper.find('[data-test="rule-delete"]').trigger('click');
    expect(wrapper.emitted('delete')?.[0]).toEqual([rule]);
  });

  it('keeps the checkbox on the rule state until the parent changes it', async () => {
    const wrapper = mount(RuleList, {
      props: { rules: [rule], canUpdate: true },
      global: { stubs },
    });
    const box = () =>
      wrapper.find('[data-test="rule-enabled"]').element as HTMLInputElement;
    await wrapper.find('[data-test="rule-enabled"]').setValue(false);
    expect(wrapper.emitted('toggle')?.[0]).toEqual([rule, false]);
    // The click is undone: the parent has not changed the rule (yet).
    expect(box().checked).toBe(true);
    await wrapper.setProps({ rules: [{ ...rule, enabled: false }] });
    expect(box().checked).toBe(false);
    expect(wrapper.find('label').text()).toContain('Off');
  });

  it('hides changes without permission and shows the empty state', () => {
    const wrapper = mount(RuleList, {
      props: { rules: [rule] },
      global: { stubs },
    });
    expect(
      wrapper.find('[data-test="rule-enabled"]').attributes('disabled'),
    ).toBeDefined();
    expect(wrapper.find('[data-test="rule-delete"]').exists()).toBe(false);
    const empty = mount(RuleList, { props: { rules: [] }, global: { stubs } });
    expect(empty.find('[data-test="rules-empty"]').exists()).toBe(true);
  });
});
