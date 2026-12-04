import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent } from 'vue';
import { AxiosError, type AxiosResponse } from 'axios';
import type { Dashboard } from '@/stores/filters';
import { FilterParser } from '@/parsers/labelfilter';

const toastAdd = vi.hoisted(() => vi.fn());
const execute = vi.hoisted(() => vi.fn());

vi.mock('primevue/usetoast', () => ({
  useToast: () => ({ add: toastAdd }),
}));

vi.mock('@/composables/axios', () => ({
  useDataApi: () => ({ execute }),
}));

import FilterEditModal from '../FilterEditModal.vue';

const DialogStub = defineComponent({ template: '<div><slot /></div>' });
const FilterFormStub = defineComponent({
  emits: ['submit'],
  template:
    '<button type="button" data-testid="submit" @click="$emit(\'submit\', { name: \'Payments\' })" />',
});

function apiError(status: number, body?: string): AxiosError {
  return new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, null, {
    status,
    statusText: '',
    headers: {},
    config: {},
    data: body ? { errors: { body } } : {},
  } as AxiosResponse);
}

function mountModal() {
  const dashboard: Dashboard = {
    id: 'd1',
    name: 'Payments',
    sspId: null,
    filter: new FilterParser('team=payments').parse(),
    controls: [],
    components: [],
  };
  return mount(FilterEditModal, {
    props: { visible: true, dashboard },
    global: {
      stubs: { Dialog: DialogStub, FilterForm: FilterFormStub },
    },
  });
}

describe('FilterEditModal', () => {
  beforeEach(() => {
    toastAdd.mockReset();
    execute.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it("shows the API's reason when the update is rejected", async () => {
    execute.mockRejectedValue(
      apiError(409, 'badge slug "payments" is already in use'),
    );
    const wrapper = mountModal();

    await wrapper.find('[data-testid="submit"]').trigger('click');
    await flushPromises();

    expect(toastAdd).toHaveBeenCalledTimes(1);
    expect(toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'error',
        summary: 'Failed to update filter',
        detail: 'badge slug "payments" is already in use',
      }),
    );
    expect(wrapper.emitted('saved')).toBeUndefined();
  });

  it('adds no toast of its own on a 403', async () => {
    execute.mockRejectedValue(apiError(403, 'forbidden'));
    const wrapper = mountModal();

    await wrapper.find('[data-testid="submit"]').trigger('click');
    await flushPromises();

    expect(toastAdd).not.toHaveBeenCalled();
    expect(wrapper.emitted('saved')).toBeUndefined();
  });

  it('closes and reports success when the update is saved', async () => {
    execute.mockResolvedValue(undefined);
    const wrapper = mountModal();

    await wrapper.find('[data-testid="submit"]').trigger('click');
    await flushPromises();

    expect(execute).toHaveBeenCalledWith('/api/filters/d1', {
      data: { name: 'Payments' },
    });
    expect(wrapper.emitted('saved')).toHaveLength(1);
    expect(wrapper.emitted('update:visible')).toEqual([[false]]);
    expect(toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'success' }),
    );
  });
});
