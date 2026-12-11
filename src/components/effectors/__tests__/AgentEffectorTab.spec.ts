import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, AxiosHeaders } from 'axios';
import AgentEffectorTab from '../AgentEffectorTab.vue';
import type { AgentEffector, AgentEffectorStatus } from '@/types/effectors';

const state = vi.hoisted(() => ({
  getAgentEffector: vi.fn(),
  setBaseUrl: vi.fn(),
  toastAdd: vi.fn(),
}));

vi.mock('primevue/usetoast', () => ({
  useToast: () => ({ add: state.toastAdd }),
}));
vi.mock('@/composables/effectors', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/composables/effectors')>()),
  useAgentEffector: () => ({
    getAgentEffector: state.getAgentEffector,
    setBaseUrl: state.setBaseUrl,
  }),
}));

const stubs = {
  RouterLink: {
    props: ['to'],
    template: '<a :data-to="JSON.stringify(to)"><slot /></a>',
  },
};

function view(over: Partial<AgentEffector> = {}): AgentEffector {
  return {
    agent: 'ag',
    agentName: 'platform-notify',
    baseUrl: 'https://agent.example',
    webhookUrl: 'https://agent.example/v1/webhook',
    status: 'ready',
    verifiedAt: '2026-01-01T00:00:00Z',
    instances: [
      {
        instanceId: '3c9e0000-1111',
        version: '1.9.0',
        revision: 2,
        registeredAt: '2026-01-01T00:00:00Z',
        heartbeatAt: new Date().toISOString(),
        fresh: true,
      },
      {
        instanceId: '4d000000-2222',
        version: '1.8.0',
        revision: 1,
        registeredAt: '2026-01-01T00:00:00Z',
        fresh: false,
      },
    ],
    actions: [
      {
        name: 'notify-platform',
        description: 'Short alert',
        plugin: 'slack',
        effect: 'notify',
        ruleKinds: ['state', 'event'],
        targets: {
          include: ['slack-channel:#platform-*'],
          exclude: ['slack-channel:#platform-secret'],
        },
        targetSchemes: [],
        fresh: true,
      },
    ],
    usedBy: [
      {
        ruleId: 'r1',
        ruleName: 'Payments',
        ruleActionId: 'a1',
        effectorAction: 'notify-platform',
        status: 'ok',
      },
      {
        ruleId: 'r1',
        ruleName: 'Payments',
        ruleActionId: 'a2',
        effectorAction: 'notify-platform',
        status: 'degraded',
      },
      {
        ruleId: 'r2',
        ruleName: 'Baseline',
        ruleActionId: 'a3',
        effectorAction: 'notify-platform',
        status: 'ok',
      },
    ],
    deliveries: { attempts: 1000, delivered: 998, failed: 2 },
    ...over,
  };
}

function mountTab(isAdmin = true) {
  return mount(AgentEffectorTab, {
    props: { agentId: 'ag', isAdmin },
    global: { stubs },
  });
}

beforeEach(() => vi.clearAllMocks());

describe('AgentEffectorTab', () => {
  it.each<[AgentEffectorStatus, string]>([
    ['not-set', 'No base URL is set'],
    ['pending-verify', 'Waiting for the agent to answer'],
    ['ready', 'effect instances are delivered'],
    ['failing', 'Deliveries to this agent are failing'],
  ])('explains the %s status', async (status, text) => {
    state.getAgentEffector.mockResolvedValue(
      view({ status, ...(status === 'not-set' ? { baseUrl: undefined } : {}) }),
    );
    const wrapper = mountTab();
    await flushPromises();
    expect(wrapper.find('[data-test="effector-status"]').text()).toBe(status);
    expect(wrapper.find('[data-test="effector-status-text"]').text()).toContain(
      text,
    );
  });

  it('shows instances, registered actions, users and deliveries', async () => {
    state.getAgentEffector.mockResolvedValue(view());
    const wrapper = mountTab();
    await flushPromises();
    const instances = wrapper.find('[data-test="effector-instances"]').text();
    expect(instances).toContain('3c9e0000');
    expect(instances).toContain('1.9.0');
    expect(instances).toContain('fresh');
    expect(instances).toContain('stale');
    const actions = wrapper.find('[data-test="effector-actions"]').text();
    expect(actions).toContain('notify-platform');
    expect(actions).toContain('state, event');
    expect(actions).toContain('except slack-channel:#platform-secret');
    // An action's `effect` (notify, remediate-apply) is its kind: "Effect" names the
    // user's trigger + actions.
    const headers = wrapper
      .findAll('[data-test="effector-actions"] th')
      .map((th) => th.text());
    expect(headers).toContain('Kind');
    expect(headers).toContain('Trigger kinds');
    expect(headers).not.toContain('Effect');
    expect(wrapper.find('[data-test="effector-used-by"]').text()).toBe(
      '3 effect action(s) in 2 effect(s) (1 degraded).',
    );
    expect(
      wrapper
        .findAll('[data-test="effector-used-by-rule"]')
        .map((r) => r.text()),
    ).toEqual(['Payments', 'Payments', 'Baseline']);
    expect(
      wrapper.find('[data-test="effector-used-by-rule"]').attributes('data-to'),
    ).toBe(
      JSON.stringify({ name: 'admin-effect-detail', params: { id: 'r1' } }),
    );
    expect(wrapper.find('[data-test="effector-deliveries"]').text()).toBe(
      'Webhook calls accepted: 998 of 1000, 2 failed',
    );
  });

  it('says the agent was not found instead of offering a base URL', async () => {
    state.getAgentEffector.mockResolvedValue(null);
    const wrapper = mountTab();
    await flushPromises();
    expect(
      wrapper.find('[data-test="effector-agent-not-found"]').text(),
    ).toContain('Agent not found');
    expect(wrapper.find('[data-test="effector-status"]').exists()).toBe(false);
    expect(wrapper.find('[data-test="effector-base-url-form"]').exists()).toBe(
      false,
    );
  });

  it('accepts http and https base URLs and saves them', async () => {
    state.getAgentEffector.mockResolvedValue(
      view({ status: 'not-set', baseUrl: undefined }),
    );
    state.setBaseUrl.mockResolvedValue(
      view({ status: 'pending-verify', baseUrl: 'http://new.example' }),
    );
    const wrapper = mountTab();
    await flushPromises();
    const input = wrapper.find('[data-test="effector-base-url"]');
    const save = wrapper.find('[data-test="effector-base-url-save"]');
    expect(save.attributes('disabled'), 'empty').toBeDefined();
    await input.setValue('   ');
    expect(save.attributes('disabled'), 'blank').toBeDefined();
    // No client-side https-only check: an API that allows insecure webhooks accepts http.
    await input.setValue('http://new.example');
    expect(wrapper.find('[data-test="effector-base-url-error"]').exists()).toBe(
      false,
    );
    expect(save.attributes('disabled')).toBeUndefined();
    await wrapper
      .find('[data-test="effector-base-url-form"]')
      .trigger('submit');
    await flushPromises();
    expect(state.setBaseUrl).toHaveBeenCalledWith('ag', 'http://new.example');
    expect(wrapper.find('[data-test="effector-status"]').text()).toBe(
      'pending-verify',
    );
  });

  it('shows the API error for the base URL', async () => {
    state.getAgentEffector.mockResolvedValue(view());
    const err = new AxiosError('422', '422');
    err.response = {
      status: 422,
      data: { errors: { 'base-url': 'must be https' } },
      statusText: '',
      headers: {},
      config: { headers: new AxiosHeaders() },
    };
    state.setBaseUrl.mockRejectedValue(err);
    const wrapper = mountTab();
    await flushPromises();
    await wrapper
      .find('[data-test="effector-base-url"]')
      .setValue('https://other.example');
    await wrapper
      .find('[data-test="effector-base-url-form"]')
      .trigger('submit');
    await flushPromises();
    expect(wrapper.find('[data-test="effector-base-url-error"]').text()).toBe(
      'must be https',
    );
    await wrapper
      .find('[data-test="effector-base-url"]')
      .setValue('https://third.example');
    expect(wrapper.find('[data-test="effector-base-url-error"]').exists()).toBe(
      false,
    );
  });

  // The API removed the resync route (api #640): agents fetch their effects only at
  // startup, so there is nothing to request, even for an admin with a base URL set.
  it('offers no resync', async () => {
    state.getAgentEffector.mockResolvedValue(view());
    const wrapper = mountTab();
    await flushPromises();
    expect(wrapper.find('[data-test="effector-status"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="effector-resync"]').exists()).toBe(false);
    expect(wrapper.text()).not.toMatch(/resync/i);
  });

  it('is read-only without admin:manage', async () => {
    state.getAgentEffector.mockResolvedValue(view());
    const wrapper = mountTab(false);
    await flushPromises();
    expect(wrapper.find('[data-test="effector-base-url-form"]').exists()).toBe(
      false,
    );
    expect(wrapper.find('[data-test="effector-instances"]').exists()).toBe(
      true,
    );
  });

  it('checks the base URL as it is typed, server errors first', async () => {
    state.getAgentEffector.mockResolvedValue(
      view({ status: 'not-set', baseUrl: undefined }),
    );
    const wrapper = mountTab();
    await flushPromises();
    const form = wrapper.find('[data-test="effector-base-url-form"]');
    // The field's own check replaces the browser's bubble for type="url".
    expect(form.attributes('novalidate')).toBeDefined();
    const input = wrapper.find('[data-test="effector-base-url"]');
    const save = wrapper.find('[data-test="effector-base-url-save"]');
    const error = () => wrapper.find('[data-test="effector-base-url-error"]');
    for (const [value, message] of [
      ['agent.example', 'Enter an absolute URL'],
      ['ftp://agent.example', 'Use an http or https URL'],
      ['https://user:pw@agent.example', 'user name or password'],
      ['https://agent.example/?a=1', 'Remove the query'],
      ['https://agent.example/?', 'Remove the query'],
      ['https://agent.example/#x', 'Remove the fragment'],
    ]) {
      await input.setValue(value);
      expect(error().text()).toContain(message);
      expect(save.attributes('disabled')).toBeDefined();
    }
    await input.setValue('https://agent.example/base');
    expect(error().exists()).toBe(false);
    expect(save.attributes('disabled')).toBeUndefined();
    state.setBaseUrl.mockRejectedValue(
      Object.assign(new AxiosError('422'), {
        response: {
          status: 422,
          data: { errors: { 'base-url': 'must use https' } },
          statusText: '',
          headers: {},
          config: { headers: new AxiosHeaders() },
        },
      }),
    );
    await form.trigger('submit');
    await flushPromises();
    expect(error().text()).toBe('must use https');
    await input.setValue('https://agent.example/other');
    expect(error().exists()).toBe(false);
  });

  it('says how many instances failed to apply when the API reports it', async () => {
    state.getAgentEffector.mockResolvedValue(
      view({
        deliveries: { attempts: 7, delivered: 7, failed: 0, appliedFailed: 2 },
      }),
    );
    const wrapper = mountTab();
    await flushPromises();
    const d = wrapper.find('[data-test="effector-deliveries"]');
    expect(d.text()).toContain('Webhook calls accepted: 7 of 7');
    expect(d.text()).not.toContain('failed,');
    expect(wrapper.find('[data-test="effector-applied-failed"]').text()).toBe(
      '2 instances failed to apply',
    );
  });

  it('says when there were no webhook calls, without applied failures', async () => {
    state.getAgentEffector.mockResolvedValue(
      view({ deliveries: { attempts: 0, delivered: 0, failed: 0 } }),
    );
    const wrapper = mountTab();
    await flushPromises();
    expect(wrapper.find('[data-test="effector-deliveries"]').text()).toBe(
      'No webhook calls',
    );
    expect(wrapper.find('[data-test="effector-applied-failed"]').exists()).toBe(
      false,
    );
  });
});
