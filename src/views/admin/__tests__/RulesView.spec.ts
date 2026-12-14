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

const box = (wrapper: ReturnType<typeof mountView>) =>
  wrapper.find('[data-test="rule-enabled"]').element as HTMLInputElement;

describe('RulesView', () => {
  it('confirms that disabling clears effects, then unticks after the reload', async () => {
    const wrapper = mountView();
    await flushPromises();
    await wrapper.find('[data-test="rule-enabled"]').setValue(false);
    const options = state.confirmRequire.mock.calls[0][0];
    expect(options.message).toContain('Every active instance is cleared');
    expect(state.setRuleEnabled).not.toHaveBeenCalled();
    // Still on while the confirm is open.
    expect(box(wrapper).checked).toBe(true);
    state.listRules.mockResolvedValue([{ ...rule, enabled: false }]);
    await options.accept();
    await flushPromises();
    expect(state.setRuleEnabled).toHaveBeenCalledWith('r1', false);
    // Mount, then once after saving.
    expect(state.listRules).toHaveBeenCalledTimes(2);
    expect(box(wrapper).checked).toBe(false);
  });

  // PrimeVue's ConfirmDialog: Cancel calls reject() and hides without onHide; the close icon,
  // Escape and the mask call onHide. Either way the box stays on, with no reload.
  it.each([
    ['Cancel', 'reject'],
    ['the close icon or Escape', 'onHide'],
  ])(
    'leaves the checkbox on when %s dismisses the confirm',
    async (_, hook) => {
      const wrapper = mountView();
      await flushPromises();
      await wrapper.find('[data-test="rule-enabled"]').setValue(false);
      state.confirmRequire.mock.calls[0][0][hook]?.();
      await flushPromises();
      expect(state.setRuleEnabled).not.toHaveBeenCalled();
      expect(state.listRules).toHaveBeenCalledTimes(1);
      expect(box(wrapper).checked).toBe(true);
      expect(wrapper.find('label').text()).toContain('On');
    },
  );

  it('leaves the checkbox matching the server when disabling fails', async () => {
    state.setRuleEnabled.mockRejectedValue(new Error('boom'));
    const wrapper = mountView();
    await flushPromises();
    await wrapper.find('[data-test="rule-enabled"]').setValue(false);
    await state.confirmRequire.mock.calls[0][0].accept();
    await flushPromises();
    expect(state.toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'error' }),
    );
    expect(box(wrapper).checked).toBe(true);
  });

  it('enables without confirming, and ticks after the reload', async () => {
    state.listRules.mockResolvedValue([{ ...rule, enabled: false }]);
    const wrapper = mountView();
    await flushPromises();
    state.listRules.mockResolvedValue([rule]);
    await wrapper.find('[data-test="rule-enabled"]').setValue(true);
    expect(state.confirmRequire).not.toHaveBeenCalled();
    expect(state.setRuleEnabled).toHaveBeenCalledWith('r1', true);
    await flushPromises();
    expect(box(wrapper).checked).toBe(true);
  });

  it('deletes after confirming', async () => {
    const wrapper = mountView();
    await flushPromises();
    await wrapper.find('[data-test="rule-delete"]').trigger('click');
    await state.confirmRequire.mock.calls[0][0].accept();
    expect(state.deleteRule).toHaveBeenCalledWith('r1');
  });
});
