import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EffectDetailView from '../EffectDetailView.vue';

const state = vi.hoisted(() => ({
  params: { id: 'r1', effectId: 'e1' } as Record<string, string>,
  getEffect: vi.fn(),
  getEffectHistory: vi.fn(),
  getEffectDeliveries: vi.fn(),
  redeliverEffect: vi.fn(),
  toastAdd: vi.fn(),
}));

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: state.params }),
  RouterLink: { props: ['to'], template: '<a><slot /></a>' },
}));
vi.mock('primevue/usetoast', () => ({
  useToast: () => ({ add: state.toastAdd }),
}));
vi.mock('@/composables/usePermissions', () => ({
  usePermissions: () => ({ can: () => true }),
}));
vi.mock('@/composables/effectors', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/composables/effectors')>()),
  useEffects: () => ({
    getEffect: state.getEffect,
    getEffectHistory: state.getEffectHistory,
    getEffectDeliveries: state.getEffectDeliveries,
    redeliverEffect: state.redeliverEffect,
  }),
}));

const stubs = {
  RouterLinkButton: { props: ['to'], template: '<a><slot /></a>' },
};

beforeEach(() => {
  vi.clearAllMocks();
  state.getEffect.mockResolvedValue({
    id: 'e1',
    ruleId: 'r1',
    target: 'slack-channel:#a',
    effectorAction: 'notify',
    state: 'active',
    generation: 2,
    repeatCount: 0,
    held: true,
    subjects: [],
  });
  state.getEffectHistory.mockResolvedValue([]);
  state.getEffectDeliveries.mockResolvedValue([]);
});

describe('EffectDetailView', () => {
  it('loads the effect, history and deliveries and redelivers', async () => {
    state.redeliverEffect.mockResolvedValue({});
    const wrapper = mount(EffectDetailView, { global: { stubs } });
    await flushPromises();
    expect(state.getEffect).toHaveBeenCalledWith('e1');
    expect(state.getEffectHistory).toHaveBeenCalledWith('e1');
    expect(state.getEffectDeliveries).toHaveBeenCalledWith('e1');
    expect(wrapper.find('[data-test="effect-detail"]').exists()).toBe(true);
    await wrapper.find('[data-test="effect-redeliver"]').trigger('click');
    await flushPromises();
    expect(state.redeliverEffect).toHaveBeenCalledWith('e1');
    expect(state.getEffect).toHaveBeenCalledTimes(2);
    expect(state.toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'success' }),
    );
  });

  it('shows a history or deliveries failure in its section only', async () => {
    state.getEffectDeliveries.mockRejectedValue(new Error('Network Error'));
    const wrapper = mount(EffectDetailView, { global: { stubs } });
    await flushPromises();
    expect(wrapper.find('[data-test="effect-detail"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="effect-deliveries-error"]').text()).toBe(
      'Network Error',
    );
    expect(wrapper.text()).not.toContain('No deliveries in the last 24 hours');
    expect(wrapper.find('[data-test="effect-history-error"]').exists()).toBe(
      false,
    );
  });

  it('says when the effect cannot be loaded', async () => {
    state.getEffect.mockRejectedValue(new Error('gone'));
    const wrapper = mount(EffectDetailView, { global: { stubs } });
    await flushPromises();
    expect(wrapper.text()).toContain('Error loading the instance.');
  });
});
