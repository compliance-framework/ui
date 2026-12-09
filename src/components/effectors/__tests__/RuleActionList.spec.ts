import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import RuleActionList from '../RuleActionList.vue';
import { draftFromAction } from '../drafts';
import type { RuleAction } from '@/types/effectors';

const fixed = {
  id: 'a1',
  effector: { agent: 'ag', agentName: 'platform-notify', action: 'notify' },
  target: { identity: 'slack-channel:#platform' },
  repeat: '24h',
  maxRepeats: 3,
  params: { show_labels: false, on: { repeated: { text: 'Still {{.Rule}}' } } },
  status: 'ok',
  createdAt: '',
  updatedAt: '',
} as RuleAction;

const expr = {
  id: 'a2',
  effector: { agent: 'ag2', action: 'protect' },
  target: { expr: '"github-repo:" + subject.labels["repo"]' },
  status: 'degraded',
  createdAt: '',
  updatedAt: '',
} as RuleAction;

describe('RuleActionList', () => {
  it('shows each action from the API as a draft, with its parameters', () => {
    const wrapper = mount(RuleActionList, {
      props: { actions: [fixed, expr].map(draftFromAction) },
    });
    const rows = wrapper.findAll('[data-test="rule-action-row"]');
    expect(rows).toHaveLength(2);
    expect(rows[0].text()).toContain('platform-notify / notify');
    expect(rows[0].text()).toContain('Target: slack-channel:#platform');
    expect(rows[0].text()).toContain('Repeat every 24h, up to 3');
    expect(
      rows[0].find('[data-test="rule-action-params"]').text(),
    ).toMatchInlineSnapshot(
      `"Parameters:show_labelsfalseon.repeated.textStill {{.Rule}}"`,
    );
    // No agent name: the agent's ID; an expression target is labelled as one.
    expect(rows[1].text()).toContain('ag2 / protect');
    expect(rows[1].text()).toContain(
      'Target expression: "github-repo:" + subject.labels["repo"]',
    );
    expect(rows[1].find('[data-status="degraded"]').exists()).toBe(true);
    expect(rows[1].find('[data-test="rule-action-params"]').exists()).toBe(
      false,
    );
    expect(wrapper.find('[data-test="rule-action-add"]').exists()).toBe(false);
  });

  it("shows each row's field errors and emits add, edit and remove", async () => {
    const wrapper = mount(RuleActionList, {
      props: {
        actions: [fixed, expr].map(draftFromAction),
        editable: true,
        errors: {
          'actions[1].target.expr': 'undefined field',
          'trigger.when': 'not this row',
        },
      },
    });
    const rows = wrapper.findAll('[data-test="rule-action-row"]');
    expect(rows[0].find('[data-test="rule-action-error"]').exists()).toBe(
      false,
    );
    expect(rows[1].find('[data-test="rule-action-error"]').text()).toBe(
      'target.expr: undefined field',
    );
    await rows[1].find('[data-test="rule-action-edit"]').trigger('click');
    await rows[0].find('[data-test="rule-action-remove"]').trigger('click');
    await wrapper.find('[data-test="rule-action-add"]').trigger('click');
    expect(wrapper.emitted('edit')).toEqual([[1]]);
    expect(wrapper.emitted('remove')).toEqual([[0]]);
    expect(wrapper.emitted('add')).toHaveLength(1);
  });

  it('says a rule without actions does nothing', () => {
    const wrapper = mount(RuleActionList, { props: { actions: [] } });
    expect(wrapper.find('[data-test="actions-empty"]').text()).toContain(
      'An effect needs at least one action',
    );
  });

  it('keeps the last action of a saved effect, and shows a bare actions error', () => {
    const wrapper = mount(RuleActionList, {
      props: {
        actions: [draftFromAction(fixed)],
        editable: true,
        keepLast: true,
        errors: { actions: 'at least one action is required' },
      },
    });
    const remove = wrapper.find('[data-test="rule-action-remove"]');
    expect(remove.attributes('disabled')).toBeDefined();
    expect(remove.element.parentElement?.getAttribute('title')).toContain(
      'An effect needs at least one action',
    );
    expect(wrapper.find('[data-test="actions-error"]').text()).toBe(
      'at least one action is required',
    );
    const two = mount(RuleActionList, {
      props: {
        actions: [fixed, expr].map(draftFromAction),
        editable: true,
        keepLast: true,
      },
    });
    for (const b of two.findAll('[data-test="rule-action-remove"]')) {
      expect(b.attributes('disabled')).toBeUndefined();
    }
  });
});
