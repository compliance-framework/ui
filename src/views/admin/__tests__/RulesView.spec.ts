import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import RulesView from '../RulesView.vue';
import type { Rule } from '@/types/effectors';

const state = vi.hoisted(() => ({
  listRules: vi.fn(),
  setRuleEnabled: vi.fn(),
  deleteRule: vi.fn(),
  confirmRequire: vi.fn(),
  toastAdd: vi.fn(),
}));

vi.mock('primevue/useconfirm', () => ({
  useConfirm: () => ({ require: state.confirmRequire }),
}));
vi.mock('primevue/usetoast', () => ({
  useToast: () => ({ add: state.toastAdd }),
}));
vi.mock('@/composables/usePermissions', () => ({
  usePermissions: () => ({ can: () => true }),
}));
vi.mock('@/composables/effectors', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/composables/effectors')>()),
  useRules: () => ({
    listRules: state.listRules,
    setRuleEnabled: state.setRuleEnabled,
    deleteRule: state.deleteRule,
  }),
}));

const rule = {
  id: 'r1',
  name: 'R',
  description: '',
  enabled: true,
  trigger: { source: 'evidence', when: 'true' },
  actions: [],
  createdAt: '',
  updatedAt: '',
} as Rule;

function mountView() {
  return mount(RulesView, {
    global: {
      stubs: {
        RouterLink: { props: ['to'], template: '<a><slot /></a>' },
        RouterLinkButton: { props: ['to'], template: '<a><slot /></a>' },
      },
    },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  state.listRules.mockResolvedValue([rule]);
});

describe('RulesView', () => {
  it('confirms that disabling clears effects before disabling', async () => {
    const wrapper = mountView();
    await flushPromises();
    await wrapper.find('[data-test="rule-enabled"]').setValue(false);
    const options = state.confirmRequire.mock.calls[0][0];
    expect(options.message).toContain('Every active instance is cleared');
    expect(state.setRuleEnabled).not.toHaveBeenCalled();
    await options.accept();
    options.onHide();
    await flushPromises();
    expect(state.setRuleEnabled).toHaveBeenCalledWith('r1', false);
    // Mount, then once after saving: hiding the dialog doesn't reload again.
    expect(state.listRules).toHaveBeenCalledTimes(2);
  });

  it('puts the toggle back when disabling is cancelled', async () => {
    const wrapper = mountView();
    await flushPromises();
    await wrapper.find('[data-test="rule-enabled"]').setValue(false);
    state.confirmRequire.mock.calls[0][0].onHide();
    await flushPromises();
    expect(state.setRuleEnabled).not.toHaveBeenCalled();
    expect(state.listRules).toHaveBeenCalledTimes(2);
  });

  it('enables without confirming', async () => {
    state.listRules.mockResolvedValue([{ ...rule, enabled: false }]);
    const wrapper = mountView();
    await flushPromises();
    await wrapper.find('[data-test="rule-enabled"]').setValue(true);
    expect(state.confirmRequire).not.toHaveBeenCalled();
    expect(state.setRuleEnabled).toHaveBeenCalledWith('r1', true);
  });

  it('deletes after confirming', async () => {
    const wrapper = mountView();
    await flushPromises();
    await wrapper.find('[data-test="rule-delete"]').trigger('click');
    await state.confirmRequire.mock.calls[0][0].accept();
    expect(state.deleteRule).toHaveBeenCalledWith('r1');
  });
});
