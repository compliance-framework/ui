import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computed } from 'vue';
import { AxiosError, AxiosHeaders } from 'axios';
import RuleEditView from '../RuleEditView.vue';
import { evidenceSource } from '@/components/effectors/__tests__/fixtures';
import type { Rule } from '@/types/effectors';

const state = vi.hoisted(() => ({
  params: {} as Record<string, string>,
  push: vi.fn(),
  createRule: vi.fn(),
  updateRule: vi.fn(),
  getRule: vi.fn(),
  toastAdd: vi.fn(),
}));

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: state.params }),
  useRouter: () => ({ push: state.push }),
}));
vi.mock('primevue/usetoast', () => ({
  useToast: () => ({ add: state.toastAdd }),
}));
vi.mock('@/components/code-editor', async () => {
  const stub = await import('@/components/effectors/__tests__/codeEditorStub');
  const real =
    await import('@/components/code-editor/languages/cel-completion');
  return { CodeEditor: stub.CodeEditor, parseCelIssues: real.parseCelIssues };
});
vi.mock('@/composables/effectors', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/composables/effectors')>()),
  useRuleSources: () => ({
    sources: computed(() => [evidenceSource]),
    sourceByName: (n: string) =>
      n === 'evidence' ? evidenceSource : undefined,
  }),
  useRules: () => ({
    createRule: state.createRule,
    updateRule: state.updateRule,
    getRule: state.getRule,
  }),
}));

function mountView() {
  return mount(RuleEditView, {
    global: {
      stubs: {
        RouterLinkButton: { props: ['to'], template: '<a><slot /></a>' },
        Message: { template: '<div><slot /></div>' },
        RulePreview: {
          name: 'RulePreview',
          props: ['input', 'disabled'],
          emits: ['field-errors'],
          template: '<div />',
        },
      },
    },
  });
}

function unprocessable(errors: Record<string, string>) {
  const err = new AxiosError('422', '422');
  err.response = {
    status: 422,
    data: { errors },
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
  };
  return err;
}

beforeEach(() => {
  vi.clearAllMocks();
  state.params = {};
});

describe('RuleEditView (create)', () => {
  it('creates a rule from the trigger form', async () => {
    state.createRule.mockResolvedValue({ id: 'r9', warnings: [] });
    const wrapper = mountView();
    await flushPromises();
    const save = wrapper.find('[data-test="rule-save"]');
    expect(save.attributes('disabled')).toBeDefined();
    await wrapper.find('[data-test="rule-name"]').setValue('Payments alerts');
    await wrapper
      .find('[data-test="cel-editor"] textarea')
      .setValue('subject.status == "not-satisfied"');
    await wrapper.find('[data-test="rule-for"]').setValue('15m');
    await save.trigger('click');
    await flushPromises();
    expect(state.createRule).toHaveBeenCalledWith({
      name: 'Payments alerts',
      description: '',
      enabled: true,
      trigger: {
        source: 'evidence',
        when: 'subject.status == "not-satisfied"',
        for: '15m',
      },
      actions: [],
    });
    expect(state.push).toHaveBeenCalledWith({
      name: 'admin-rule-detail',
      params: { id: 'r9' },
    });
  });

  it('shows 422 field errors next to the fields', async () => {
    state.createRule.mockRejectedValue(
      unprocessable({
        name: 'required',
        'trigger.when': "line 1, col 9: undefined field 'staus'",
      }),
    );
    const wrapper = mountView();
    await flushPromises();
    await wrapper.find('[data-test="rule-name"]').setValue('x');
    await wrapper
      .find('[data-test="cel-editor"] textarea')
      .setValue('subject.staus');
    await wrapper.find('[data-test="rule-save"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-test="rule-message"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="rule-form"]').text()).toContain(
      'required',
    );
    expect(wrapper.find('[data-test="cel-errors"]').text()).toContain(
      "undefined field 'staus'",
    );
    expect(state.push).not.toHaveBeenCalled();
  });

  it('previews the rule as written and shows its field errors', async () => {
    const wrapper = mountView();
    await flushPromises();
    const preview = wrapper.findComponent({ name: 'RulePreview' });
    expect(preview.props('disabled')).toBe(true);
    await wrapper.find('[data-test="rule-name"]').setValue('R');
    await wrapper.find('[data-test="cel-editor"] textarea').setValue('true');
    expect(preview.props('disabled')).toBe(false);
    expect(preview.props('input')()).toMatchObject({
      name: 'R',
      trigger: { source: 'evidence', when: 'true' },
      actions: [],
    });
    preview.vm.$emit('field-errors', { 'trigger.when': 'line 1, col 1: bad' });
    await flushPromises();
    expect(wrapper.find('[data-test="rule-message"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="cel-errors"]').text()).toContain('bad');
    preview.vm.$emit('field-errors', {});
    await flushPromises();
    expect(wrapper.find('[data-test="rule-message"]').exists()).toBe(false);
  });

  it('shows any other failure as a message', async () => {
    state.createRule.mockRejectedValue(new Error('Network Error'));
    const wrapper = mountView();
    await flushPromises();
    await wrapper.find('[data-test="rule-name"]').setValue('x');
    await wrapper.find('[data-test="cel-editor"] textarea').setValue('true');
    await wrapper.find('[data-test="rule-save"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-test="rule-message"]').text()).toBe(
      'Network Error',
    );
  });
});

describe('RuleEditView (edit)', () => {
  const rule: Rule = {
    id: 'r1',
    name: 'R',
    description: '',
    enabled: true,
    trigger: { source: 'evidence', kind: 'state', when: 'true', for: '30m' },
    actions: [
      {
        id: 'a1',
        effector: {
          agent: 'agent-notify',
          agentName: 'platform-notify',
          action: 'notify-platform',
        },
        target: { identity: 'slack-channel:#a' },
        status: 'ok',
        createdAt: '',
        updatedAt: '',
      },
    ],
    createdAt: '',
    updatedAt: '',
  };

  it('loads the rule and saves its own fields', async () => {
    state.params = { id: 'r1' };
    state.getRule.mockResolvedValue(rule);
    const wrapper = mountView();
    await flushPromises();
    expect(
      (wrapper.find('[data-test="rule-for"]').element as HTMLInputElement)
        .value,
    ).toBe('30m');
    expect(wrapper.findAll('[data-test="rule-action-row"]')).toHaveLength(1);

    state.updateRule.mockResolvedValue({ ...rule, warnings: [] });
    await wrapper.find('[data-test="rule-save"]').trigger('click');
    await flushPromises();
    expect(state.updateRule).toHaveBeenCalledWith(
      'r1',
      expect.objectContaining({
        name: 'R',
        trigger: { source: 'evidence', when: 'true', for: '30m' },
      }),
    );
    expect(state.push).toHaveBeenCalledWith({
      name: 'admin-rule-detail',
      params: { id: 'r1' },
    });
  });

  it('stays on the page to show save warnings', async () => {
    state.params = { id: 'r1' };
    state.getRule.mockResolvedValue(rule);
    state.updateRule.mockResolvedValue({
      ...rule,
      warnings: ['trigger.when: unguarded map lookup', 'other warning'],
    });
    const wrapper = mountView();
    await flushPromises();
    await wrapper.find('[data-test="rule-save"]').trigger('click');
    await flushPromises();
    expect(state.push).not.toHaveBeenCalled();
    expect(wrapper.find('[data-test="cel-warnings"]').text()).toContain(
      'unguarded map lookup',
    );
    expect(wrapper.find('[data-test="rule-warnings"]').text()).toBe(
      'other warning',
    );
  });

  it('says when the rule cannot be loaded', async () => {
    state.params = { id: 'r1' };
    state.getRule.mockRejectedValue(new Error('gone'));
    const wrapper = mountView();
    await flushPromises();
    expect(wrapper.text()).toContain('Error loading the rule.');
  });
});
