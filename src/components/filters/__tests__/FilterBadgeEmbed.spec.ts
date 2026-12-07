import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const toastAdd = vi.hoisted(() => vi.fn());

vi.mock('@/stores/config', () => ({
  useConfigStore: () => ({
    getConfig: async () => ({ API_URL: 'https://api.example.com/' }),
  }),
}));

vi.mock('primevue/usetoast', () => ({
  useToast: () => ({ add: toastAdd }),
}));

import FilterBadgeEmbed from '../FilterBadgeEmbed.vue';

const URL_ = 'https://api.example.com/api/public/badges/payments.svg';

function mountEmbed() {
  return mount(FilterBadgeEmbed, {
    props: { label: 'soc [2]', slug: 'payments' },
    global: {
      stubs: {
        SecondaryButton: {
          emits: ['click'],
          template:
            '<button type="button" @click="$emit(\'click\')"><slot /></button>',
        },
      },
    },
  });
}

describe('FilterBadgeEmbed', () => {
  beforeEach(() => {
    toastAdd.mockReset();
  });

  it('gives the public URL and an escaped Markdown embed', async () => {
    const wrapper = mountEmbed();
    await flushPromises();

    expect(wrapper.find('[data-testid="badge-public-url"]').text()).toBe(URL_);
    expect(wrapper.find('[data-testid="badge-markdown"]').text()).toBe(
      `![soc \\[2\\]](${URL_})`,
    );
    expect(wrapper.text()).toContain('Image proxies');
  });

  it('copies the URL', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const wrapper = mountEmbed();
    await flushPromises();

    await wrapper.find('[data-testid="badge-copy-url"]').trigger('click');
    await flushPromises();

    expect(writeText).toHaveBeenCalledWith(URL_);
    expect(toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'success' }),
    );
  });

  it('says when copying fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });
    const wrapper = mountEmbed();
    await flushPromises();

    await wrapper.find('[data-testid="badge-copy-markdown"]').trigger('click');
    await flushPromises();

    expect(toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'error', summary: 'Copy failed' }),
    );
  });
});
