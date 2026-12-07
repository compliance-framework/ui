import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, type AxiosResponse } from 'axios';
import CreateFormView from '../CreateFormView.vue';

const state = vi.hoisted(() => ({
  query: {} as Record<string, string>,
  push: vi.fn(),
  execute: vi.fn(),
  toastAdd: vi.fn(),
}));

vi.mock('primevue/usetoast', () => ({
  useToast: () => ({ add: state.toastAdd }),
}));

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: state.query }),
  useRouter: () => ({ push: state.push }),
}));

vi.mock('@/composables/axios', () => ({
  useDataApi: () => ({ execute: state.execute }),
  decamelizeKeys: vi.fn(),
}));

function mountView() {
  return mount(CreateFormView, {
    global: {
      stubs: {
        PageHeader: { template: '<h1><slot /></h1>' },
        PageCard: { template: '<section><slot /></section>' },
        FilterForm: {
          name: 'FilterForm',
          props: ['initialFilter', 'initialSspId'],
          emits: ['submit'],
          template: '<form />',
        },
      },
    },
  });
}

const payload = {
  name: 'Payments',
  sspId: 'ssp-1',
  filter: {
    scope: { condition: { label: 'team', operator: '=', value: 'pay' } },
  },
  controls: [],
  components: [],
};

describe('CreateFormView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.query = {};
    state.execute.mockResolvedValue({ data: { value: undefined } });
  });

  it('pre-selects the SSP given in the URL and returns to the scoped evidence page', async () => {
    state.query = { filter: 'team=pay', sspId: 'ssp-1' };
    const wrapper = mountView();
    const form = wrapper.findComponent({ name: 'FilterForm' });
    expect(form.props('initialFilter')).toBe('team=pay');
    expect(form.props('initialSspId')).toBe('ssp-1');

    form.vm.$emit('submit', payload);
    await flushPromises();

    expect(state.push).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'system:evidence' }),
    );
  });

  it('returns to the global evidence page without an SSP in the URL', async () => {
    const wrapper = mountView();
    const form = wrapper.findComponent({ name: 'FilterForm' });
    expect(form.props('initialSspId')).toBeNull();

    form.vm.$emit('submit', { ...payload, sspId: null });
    await flushPromises();

    expect(state.push).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'evidence:index' }),
    );
  });

  it('opens the new filter on the filters list when its badge is published', async () => {
    state.execute.mockResolvedValue({
      data: { value: { data: { ...payload, id: 'new-filter' } } },
    });
    const wrapper = mountView();

    wrapper.findComponent({ name: 'FilterForm' }).vm.$emit('submit', {
      ...payload,
      badge: { enabled: true, label: 'compliance', slug: 'payments' },
    });
    await flushPromises();

    expect(state.push).toHaveBeenCalledWith({
      name: 'dashboards',
      query: { badge: 'new-filter' },
    });
  });

  it('keeps the evidence redirect for an unpublished badge', async () => {
    state.execute.mockResolvedValue({
      data: { value: { data: { ...payload, id: 'new-filter' } } },
    });
    const wrapper = mountView();

    wrapper.findComponent({ name: 'FilterForm' }).vm.$emit('submit', {
      ...payload,
      sspId: null,
      badge: { enabled: false, label: 'soc 2', slug: 'payments' },
    });
    await flushPromises();

    expect(state.push).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'evidence:index' }),
    );
  });

  it("shows the API's reason when the create is rejected", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    state.execute.mockRejectedValue(
      apiError(409, 'badge slug "payments" is already in use'),
    );
    const wrapper = mountView();

    wrapper.findComponent({ name: 'FilterForm' }).vm.$emit('submit', payload);
    await flushPromises();

    expect(state.push).not.toHaveBeenCalled();
    expect(state.toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'error',
        summary: 'Failed to create filter',
        detail: 'badge slug "payments" is already in use',
      }),
    );
  });

  it('adds no toast of its own on a 403', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    state.execute.mockRejectedValue(apiError(403, 'forbidden'));
    const wrapper = mountView();

    wrapper.findComponent({ name: 'FilterForm' }).vm.$emit('submit', payload);
    await flushPromises();

    expect(state.push).not.toHaveBeenCalled();
    expect(state.toastAdd).not.toHaveBeenCalled();
  });
});

function apiError(status: number, body: string): AxiosError {
  return new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, null, {
    status,
    statusText: '',
    headers: {},
    config: {},
    data: { errors: { body } },
  } as AxiosResponse);
}
