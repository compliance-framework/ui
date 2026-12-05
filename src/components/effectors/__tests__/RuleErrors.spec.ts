import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import RuleErrors from '../RuleErrors.vue';
import type { RuleAction, RuleError } from '@/types/effectors';

const action = {
  id: 'a1',
  effector: { agent: 'ag', agentName: 'platform-notify', action: 'notify' },
  target: { expr: 'x' },
  status: 'ok',
  createdAt: '',
  updatedAt: '',
} as RuleAction;

const errors: RuleError[] = [
  {
    subjectId: '12345678-aaaa',
    expression: 'subject.labels["owner"] == "x"',
    error: 'no such key: owner',
    count: 4,
    firstSeen: '2026-01-01T00:00:00Z',
    lastSeen: new Date().toISOString(),
  },
  {
    ruleActionId: 'a1',
    subjectId: '87654321-bbbb',
    expression: '"slack-user:" + subject.labels["owner"]',
    error: 'no such key: owner',
    count: 1,
    firstSeen: '2026-01-01T00:00:00Z',
    lastSeen: '2026-01-01T00:00:00Z',
  },
];

describe('RuleErrors', () => {
  it('lists failures with where they happened', () => {
    const wrapper = mount(RuleErrors, { props: { errors, actions: [action] } });
    const rows = wrapper.findAll('[data-test="rule-error-row"]');
    expect(rows).toHaveLength(2);
    expect(rows[0].text()).toContain('12345678');
    expect(rows[0].text()).toContain('when');
    expect(rows[0].text()).toContain('no such key: owner');
    expect(rows[0].text()).toContain('4');
    expect(rows[1].text()).toContain('target of platform-notify / notify');
  });

  it('says so when nothing failed', () => {
    const wrapper = mount(RuleErrors, { props: { errors: [] } });
    expect(wrapper.find('[data-test="rule-errors-empty"]').exists()).toBe(true);
  });
});
