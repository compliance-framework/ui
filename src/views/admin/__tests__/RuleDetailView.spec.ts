import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import RuleDetailView from '../RuleDetailView.vue';
import type { Rule } from '@/types/effectors';

const state = vi.hoisted(() => ({
  params: { id: 'r1' } as Record<string, string>,
  getRule: vi.fn(),
  listRuleEffects: vi.fn(),
  listEffectorActions: vi.fn(),
}));

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: state.params }),
  RouterLink: { props: ['to'], template: '<a><slot /></a>' },
}));
vi.mock('@/composables/usePermissions', () => ({
  usePermissions: () => ({ can: () => true }),
}));
vi.mock('@/composables/effectors', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/composables/effectors')>()),
  useRules: () => ({ getRule: state.getRule }),
  useEffects: () => ({ listRuleEffects: state.listRuleEffects }),
  useEffectorActions: () => ({
    listEffectorActions: state.listEffectorActions,
  }),
}));

const stubs = {
  RouterLinkButton: { props: ['to'], template: '<a><slot /></a>' },
};

const rule = {
  id: 'r1',
  name: 'Payments alerts',
  description: '',
  enabled: false,
  trigger: { source: 'evidence', when: 'subject.status == "x"', for: '15m' },
  actions: [],
  errors: [
    {
      subjectId: 's1',
      expression: 'x',
      error: 'boom',
      count: 1,
      firstSeen: '',
      lastSeen: '',
    },
  ],
  createdAt: '',
  updatedAt: '',
} as Rule;

beforeEach(() => {
  vi.clearAllMocks();
  state.getRule.mockResolvedValue(rule);
  state.listRuleEffects.mockResolvedValue([]);
  state.listEffectorActions.mockResolvedValue([]);
});

describe('RuleDetailView', () => {
  it('shows the trigger, errors and effects, and filters effects by state', async () => {
    const wrapper = mount(RuleDetailView, { global: { stubs } });
    await flushPromises();
    expect(wrapper.find('[data-test="rule-when"]').text()).toBe(
      'subject.status == "x"',
    );
    expect(wrapper.find('[data-test="rule-enabled-status"]').text()).toBe(
      'disabled',
    );
    expect(wrapper.findAll('[data-test="rule-error-row"]')).toHaveLength(1);
    expect(state.listRuleEffects).toHaveBeenCalledWith('r1', undefined);
    await wrapper.find('[data-test="effect-state-filter"]').setValue('active');
    await flushPromises();
    expect(state.listRuleEffects).toHaveBeenLastCalledWith('r1', 'active');
  });

  it('says when the effects fail to load instead of showing none', async () => {
    state.listRuleEffects.mockRejectedValue(new Error('Network Error'));
    const wrapper = mount(RuleDetailView, { global: { stubs } });
    await flushPromises();
    expect(wrapper.find('[data-test="effects-error"]').text()).toBe(
      'Network Error',
    );
    expect(wrapper.find('[data-test="effects-empty"]').exists()).toBe(false);
  });

  it("titles the actions' parameters from the effector actions' schemas", async () => {
    state.getRule.mockResolvedValue({
      ...rule,
      actions: [
        {
          id: 'a1',
          effector: { agent: 'ag', agentName: 'n', action: 'notify' },
          target: { identity: 'slack-channel:#a' },
          params: { show_labels: true },
          status: 'ok',
          createdAt: '',
          updatedAt: '',
        },
      ],
    });
    state.listEffectorActions.mockResolvedValue([
      {
        agent: 'ag',
        name: 'notify',
        params: {
          schema: {
            type: 'object',
            properties: {
              show_labels: { type: 'boolean', title: 'Show labels' },
            },
          },
        },
      },
    ]);
    const wrapper = mount(RuleDetailView, { global: { stubs } });
    await flushPromises();
    expect(state.listEffectorActions).toHaveBeenCalled();
    expect(wrapper.find('[data-test="rule-action-param-label"]').text()).toBe(
      'Show labels',
    );
  });

  it('still shows the actions when the effector actions fail to load', async () => {
    state.listEffectorActions.mockRejectedValue(new Error('Network Error'));
    const wrapper = mount(RuleDetailView, { global: { stubs } });
    await flushPromises();
    expect(wrapper.find('[data-test="rule-when"]').exists()).toBe(true);
  });
});
