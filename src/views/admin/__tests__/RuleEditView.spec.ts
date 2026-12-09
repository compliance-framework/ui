import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, defineComponent, h } from 'vue';
import { AxiosError, AxiosHeaders } from 'axios';
import RuleEditView from '../RuleEditView.vue';
import {
  evidenceSource,
  slackAction,
} from '@/components/effectors/__tests__/fixtures';
import type { Rule } from '@/types/effectors';

const state = vi.hoisted(() => ({
  params: {} as Record<string, string>,
  push: vi.fn(),
  createRule: vi.fn(),
  updateRule: vi.fn(),
  getRule: vi.fn(),
  createAction: vi.fn(),
  updateAction: vi.fn(),
  deleteAction: vi.fn(),
  listEffectorActions: vi.fn(),
  confirmRequire: vi.fn(),
  toastAdd: vi.fn(),
}));

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: state.params }),
  useRouter: () => ({ push: state.push }),
}));
vi.mock('primevue/useconfirm', () => ({
  useConfirm: () => ({ require: state.confirmRequire }),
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
  useRuleActions: () => ({
    createAction: state.createAction,
    updateAction: state.updateAction,
    deleteAction: state.deleteAction,
  }),
  useEffectorActions: () => ({
    listEffectorActions: state.listEffectorActions,
  }),
}));

// The dialog is a Volt Dialog; the stub saves a fixed draft when asked.
const draft = {
  agent: 'agent-notify',
  agentName: 'platform-notify',
  action: 'notify-platform',
  targetMode: 'identity',
  identity: 'slack-channel:#platform',
  expr: '',
  delay: '',
  repeat: '',
  maxRepeats: null,
};
const RuleActionDialogStub = defineComponent({
  name: 'RuleActionDialog',
  props: [
    'visible',
    'action',
    'effectorActions',
    'source',
    'errors',
    'message',
    'saving',
  ],
  emits: ['update:visible', 'save'],
  setup(props, { emit }) {
    return () =>
      props.visible
        ? h('button', {
            'data-test': 'dialog-save',
            onClick: () => emit('save', { ...draft, ...(props.action ?? {}) }),
          })
        : null;
  },
});

function mountView() {
  return mount(RuleEditView, {
    global: {
      stubs: {
        RuleActionDialog: RuleActionDialogStub,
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

/** The create page with a name, a condition and one action: ready to save. */
async function filledView() {
  const wrapper = mountView();
  await flushPromises();
  await wrapper.find('[data-test="rule-name"]').setValue('x');
  await wrapper.find('[data-test="cel-editor"] textarea').setValue('true');
  await wrapper.find('[data-test="rule-action-add"]').trigger('click');
  await wrapper.find('[data-test="dialog-save"]').trigger('click');
  return wrapper;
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
  state.listEffectorActions.mockResolvedValue([slackAction]);
});

describe('RuleEditView (create)', () => {
  it('creates an effect from the trigger form and at least one action', async () => {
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
    // Without an action the API refuses the create: Save waits for one.
    expect(save.attributes('disabled')).toBeDefined();
    await wrapper.find('[data-test="rule-action-add"]').trigger('click');
    await wrapper.find('[data-test="dialog-save"]').trigger('click');
    expect(save.attributes('disabled')).toBeUndefined();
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
      actions: [
        expect.objectContaining({
          effector: { agent: 'agent-notify', action: 'notify-platform' },
        }),
      ],
    });
    expect(state.push).toHaveBeenCalledWith({
      name: 'admin-effect-detail',
      params: { id: 'r9' },
    });
  });

  it('creates a rule with its actions in one request', async () => {
    state.createRule.mockResolvedValue({ id: 'r9', warnings: [] });
    const wrapper = mountView();
    await flushPromises();
    await wrapper.find('[data-test="rule-name"]').setValue('Payments alerts');
    await wrapper
      .find('[data-test="cel-editor"] textarea')
      .setValue('subject.status == "not-satisfied"');
    await wrapper.find('[data-test="rule-for"]').setValue('15m');
    await wrapper.find('[data-test="rule-action-add"]').trigger('click');
    await wrapper.find('[data-test="dialog-save"]').trigger('click');
    expect(wrapper.findAll('[data-test="rule-action-row"]')).toHaveLength(1);

    await wrapper.find('[data-test="rule-save"]').trigger('click');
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
      actions: [
        {
          effector: { agent: 'agent-notify', action: 'notify-platform' },
          target: { identity: 'slack-channel:#platform' },
          delay: '',
          repeat: '',
          maxRepeats: undefined,
        },
      ],
    });
    expect(state.push).toHaveBeenCalledWith({
      name: 'admin-effect-detail',
      params: { id: 'r9' },
    });
  });

  it('shows 422 field errors next to the fields and the action', async () => {
    state.createRule.mockRejectedValue(
      unprocessable({
        name: 'required',
        'trigger.when': "line 1, col 9: undefined field 'staus'",
        'actions[0].target.identity': 'not allowed by notify-platform',
      }),
    );
    const wrapper = mountView();
    await flushPromises();
    await wrapper.find('[data-test="rule-name"]').setValue('x');
    await wrapper
      .find('[data-test="cel-editor"] textarea')
      .setValue('subject.staus');
    await wrapper.find('[data-test="rule-action-add"]').trigger('click');
    await wrapper.find('[data-test="dialog-save"]').trigger('click');
    await wrapper.find('[data-test="rule-save"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-test="rule-message"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="rule-form"]').text()).toContain(
      'required',
    );
    expect(wrapper.find('[data-test="cel-errors"]').text()).toContain(
      "undefined field 'staus'",
    );
    expect(wrapper.find('[data-test="rule-action-error"]').text()).toBe(
      'target.identity: not allowed by notify-platform',
    );
    expect(state.push).not.toHaveBeenCalled();
    // Removing a draft drops the positional action errors.
    await wrapper.find('[data-test="rule-action-remove"]').trigger('click');
    expect(wrapper.find('[data-test="rule-action-error"]').exists()).toBe(
      false,
    );
    expect(wrapper.find('[data-test="cel-errors"]').exists()).toBe(true);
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

  it('warns when the effector actions cannot be loaded', async () => {
    state.listEffectorActions.mockRejectedValue(new Error('Network Error'));
    mountView();
    await flushPromises();
    expect(state.toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'warn',
        detail: 'Network Error',
      }),
    );
  });

  it("drops a field's server error once it is edited, and the banner with the last", async () => {
    state.createRule.mockRejectedValue(
      unprocessable({
        name: 'an effect named x exists',
        'trigger.for': 'too long',
      }),
    );
    const wrapper = await filledView();
    await wrapper.find('[data-test="rule-for"]').setValue('15m');
    await wrapper.find('[data-test="rule-save"]').trigger('click');
    await flushPromises();
    const form = () => wrapper.find('[data-test="rule-form"]').text();
    expect(form()).toContain('an effect named x exists');
    expect(form()).toContain('too long');
    await wrapper.find('[data-test="rule-name"]').setValue('y');
    expect(form()).not.toContain('an effect named x exists');
    expect(wrapper.find('[data-test="rule-message"]').exists()).toBe(true);
    // The For field's own check shows again once its server error is gone.
    await wrapper.find('[data-test="rule-for"]').setValue('15 minutes');
    expect(form()).not.toContain('too long');
    expect(form()).toContain('Use a number and a unit');
    expect(wrapper.find('[data-test="rule-message"]').exists()).toBe(false);
  });

  it('lists server errors no field shows in the banner', async () => {
    state.createRule.mockRejectedValue(
      unprocessable({ description: 'too long', trigger: 'unsupported' }),
    );
    const wrapper = await filledView();
    await wrapper.find('[data-test="rule-save"]').trigger('click');
    await flushPromises();
    const other = wrapper.find('[data-test="rule-other-errors"]').text();
    expect(other).toContain('description: too long');
    expect(other).toContain('trigger: unsupported');
  });

  it('shows a bare actions error under the actions until one is added', async () => {
    state.createRule.mockRejectedValue(
      unprocessable({ actions: 'at least one action is required' }),
    );
    const wrapper = await filledView();
    await wrapper.find('[data-test="rule-save"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-test="actions-error"]').text()).toBe(
      'at least one action is required',
    );
    expect(wrapper.find('[data-test="rule-other-errors"]').exists()).toBe(
      false,
    );
    await wrapper.find('[data-test="rule-action-add"]').trigger('click');
    await wrapper.find('[data-test="dialog-save"]').trigger('click');
    expect(wrapper.find('[data-test="actions-error"]').exists()).toBe(false);
  });

  it('accepts a 409 that names a field as a field error', async () => {
    const conflict = unprocessable({ name: 'an effect named x exists' });
    conflict.response!.status = 409;
    state.createRule.mockRejectedValue(conflict);
    const wrapper = await filledView();
    await wrapper.find('[data-test="rule-save"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-test="rule-form"]').text()).toContain(
      'an effect named x exists',
    );
  });

  it("keeps a save's duplicate-name error through a preview, which cannot report it", async () => {
    const conflict = unprocessable({ name: 'an effect named x exists' });
    conflict.response!.status = 409;
    state.createRule.mockRejectedValue(conflict);
    const wrapper = await filledView();
    await wrapper.find('[data-test="rule-save"]').trigger('click');
    await flushPromises();
    const preview = wrapper.findComponent({ name: 'RulePreview' });
    const form = () => wrapper.find('[data-test="rule-form"]').text();
    preview.vm.$emit('field-errors', {});
    await flushPromises();
    expect(form()).toContain('an effect named x exists');
    expect(wrapper.find('[data-test="rule-message"]').exists()).toBe(true);
    preview.vm.$emit('field-errors', { 'trigger.when': 'line 1, col 1: bad' });
    await flushPromises();
    expect(form()).toContain('an effect named x exists');
    expect(wrapper.find('[data-test="cel-errors"]').text()).toContain('bad');
    // Editing the name answers it; a later preview doesn't bring it back.
    await wrapper.find('[data-test="rule-name"]').setValue('y');
    preview.vm.$emit('field-errors', {});
    await flushPromises();
    expect(form()).not.toContain('an effect named x exists');
    expect(wrapper.find('[data-test="rule-message"]').exists()).toBe(false);
  });

  it("keeps a save's 422 name error through previews, which replace only trigger and action errors", async () => {
    state.createRule.mockRejectedValue(
      unprocessable({
        name: 'a rule named "x" already exists',
        'trigger.when': 'line 1, col 1: stale when',
      }),
    );
    const wrapper = await filledView();
    await wrapper.find('[data-test="rule-save"]').trigger('click');
    await flushPromises();
    const preview = wrapper.findComponent({ name: 'RulePreview' });
    const form = () => wrapper.find('[data-test="rule-form"]').text();
    expect(form()).toContain('stale when');
    preview.vm.$emit('field-errors', {});
    await flushPromises();
    expect(form()).toContain('a rule named "x" already exists');
    expect(form()).not.toContain('stale when');
    expect(wrapper.find('[data-test="rule-message"]').exists()).toBe(true);
    preview.vm.$emit('field-errors', { 'trigger.when': 'line 1, col 1: bad' });
    await flushPromises();
    expect(form()).toContain('a rule named "x" already exists');
    expect(wrapper.find('[data-test="cel-errors"]').text()).toContain('bad');
    // Editing the name still answers it.
    await wrapper.find('[data-test="rule-name"]').setValue('y');
    preview.vm.$emit('field-errors', {});
    await flushPromises();
    expect(form()).not.toContain('a rule named "x" already exists');
    expect(wrapper.find('[data-test="rule-message"]').exists()).toBe(false);
  });

  it("keeps a later draft's errors on its row when an earlier draft is removed", async () => {
    state.createRule.mockRejectedValue(
      unprocessable({ 'actions[1].target.identity': 'second is bad' }),
    );
    const wrapper = await filledView();
    await wrapper.find('[data-test="rule-action-add"]').trigger('click');
    await wrapper.find('[data-test="dialog-save"]').trigger('click');
    await wrapper.find('[data-test="rule-save"]').trigger('click');
    await flushPromises();
    let rows = wrapper.findAll('[data-test="rule-action-row"]');
    expect(rows[1].find('[data-test="rule-action-error"]').text()).toBe(
      'target.identity: second is bad',
    );
    await rows[0].find('[data-test="rule-action-remove"]').trigger('click');
    rows = wrapper.findAll('[data-test="rule-action-row"]');
    expect(rows).toHaveLength(1);
    expect(rows[0].find('[data-test="rule-action-error"]').text()).toBe(
      'target.identity: second is bad',
    );
  });

  it('shows any other failure as a message', async () => {
    state.createRule.mockRejectedValue(new Error('Network Error'));
    const wrapper = await filledView();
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
      name: 'admin-effect-detail',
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
    expect(wrapper.text()).toContain('Error loading the effect.');
  });

  it('saves each action change as its own request', async () => {
    state.params = { id: 'r1' };
    state.getRule.mockResolvedValue(rule);
    state.updateAction.mockResolvedValue({ ...rule.actions[0], warnings: [] });
    state.createAction.mockResolvedValue({ ...rule.actions[0], id: 'a2' });
    const wrapper = mountView();
    await flushPromises();
    expect(
      (wrapper.find('[data-test="rule-for"]').element as HTMLInputElement)
        .value,
    ).toBe('30m');

    await wrapper.find('[data-test="rule-action-edit"]').trigger('click');
    await wrapper.find('[data-test="dialog-save"]').trigger('click');
    await flushPromises();
    expect(state.updateAction).toHaveBeenCalledWith(
      'r1',
      'a1',
      expect.objectContaining({ target: { identity: 'slack-channel:#a' } }),
    );

    await wrapper.find('[data-test="rule-action-add"]').trigger('click');
    await wrapper.find('[data-test="dialog-save"]').trigger('click');
    await flushPromises();
    expect(state.createAction).toHaveBeenCalledWith(
      'r1',
      expect.objectContaining({
        effector: { agent: 'agent-notify', action: 'notify-platform' },
      }),
    );
    expect(wrapper.findAll('[data-test="rule-action-row"]')).toHaveLength(2);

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
  });

  it("drops a saved action's preview errors once the action is saved", async () => {
    state.params = { id: 'r1' };
    state.getRule.mockResolvedValue(rule);
    state.updateAction.mockResolvedValue({ ...rule.actions[0], warnings: [] });
    const wrapper = mountView();
    await flushPromises();
    wrapper
      .findComponent({ name: 'RulePreview' })
      .vm.$emit('field-errors', { 'actions[0].target.identity': 'bad target' });
    await flushPromises();
    expect(wrapper.find('[data-test="rule-action-error"]').text()).toBe(
      'target.identity: bad target',
    );
    expect(wrapper.find('[data-test="rule-message"]').exists()).toBe(true);
    await wrapper.find('[data-test="rule-action-edit"]').trigger('click');
    await wrapper.find('[data-test="dialog-save"]').trigger('click');
    await flushPromises();
    expect(state.updateAction).toHaveBeenCalled();
    expect(wrapper.find('[data-test="rule-action-error"]').exists()).toBe(
      false,
    );
    expect(wrapper.find('[data-test="rule-message"]').exists()).toBe(false);
  });

  it("moves the remaining actions' preview errors with their rows when a saved action is removed", async () => {
    state.params = { id: 'r1' };
    state.getRule.mockResolvedValue({
      ...rule,
      actions: [...rule.actions, { ...rule.actions[0], id: 'a2' }],
    });
    state.deleteAction.mockResolvedValue(undefined);
    const wrapper = mountView();
    await flushPromises();
    wrapper.findComponent({ name: 'RulePreview' }).vm.$emit('field-errors', {
      'actions[0].target.identity': 'first is bad',
      'actions[1].target.identity': 'second is bad',
    });
    await flushPromises();
    await wrapper.find('[data-test="rule-action-remove"]').trigger('click');
    await state.confirmRequire.mock.calls[0][0].accept();
    await flushPromises();
    const rows = wrapper.findAll('[data-test="rule-action-row"]');
    expect(rows).toHaveLength(1);
    expect(rows[0].find('[data-test="rule-action-error"]').text()).toBe(
      'target.identity: second is bad',
    );
  });

  it('confirms before removing a saved action, and keeps the last one', async () => {
    state.params = { id: 'r1' };
    state.getRule.mockResolvedValue({
      ...rule,
      actions: [...rule.actions, { ...rule.actions[0], id: 'a2' }],
    });
    const wrapper = mountView();
    await flushPromises();
    await wrapper.find('[data-test="rule-action-remove"]').trigger('click');
    expect(state.confirmRequire).toHaveBeenCalled();
    await state.confirmRequire.mock.calls[0][0].accept();
    await flushPromises();
    expect(state.deleteAction).toHaveBeenCalledWith('r1', 'a1');
    const rows = wrapper.findAll('[data-test="rule-action-row"]');
    expect(rows).toHaveLength(1);
    const remove = wrapper.find('[data-test="rule-action-remove"]');
    expect(remove.attributes('disabled')).toBeDefined();
    expect(remove.element.parentElement?.getAttribute('title')).toBe(
      'An effect needs at least one action: disable or delete the effect instead',
    );
  });
});
