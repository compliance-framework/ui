import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import type { Dashboard } from '@/stores/filters';

vi.mock('@/stores/config', () => ({
  useConfigStore: () => ({
    getConfig: async () => ({ API_URL: 'https://api.example.com' }),
  }),
}));

vi.mock('primevue/usetoast', () => ({
  useToast: () => ({ add: vi.fn() }),
}));

import FilterBadgeEmbedDialog from '../FilterBadgeEmbedDialog.vue';

function filter(badge: Dashboard['badge']): Dashboard {
  return {
    id: 'f-1',
    name: 'Payments',
    filter: {} as Dashboard['filter'],
    controls: [],
    components: [],
    badge,
  };
}

function mountDialog(value: Dashboard | null) {
  return mount(FilterBadgeEmbedDialog, {
    props: { visible: true, filter: value },
    global: {
      stubs: {
        Dialog: {
          props: ['visible', 'header'],
          template:
            '<div v-if="visible" role="dialog" :aria-label="header"><slot /></div>',
        },
        FilterBadgeEmbed: {
          name: 'FilterBadgeEmbed',
          props: ['label', 'slug'],
          template: '<div class="embed">{{ label }} {{ slug }}</div>',
        },
      },
    },
  });
}

describe('FilterBadgeEmbedDialog', () => {
  it("shows the published badge's image and embed", async () => {
    const wrapper = mountDialog(
      filter({ enabled: true, label: 'soc 2', slug: 'payments' }),
    );
    await flushPromises();

    expect(wrapper.find('[role="dialog"]').attributes('aria-label')).toBe(
      'Public badge: Payments',
    );
    const img = wrapper.find('[data-testid="badge-embed-dialog-image"]');
    expect(img.attributes('src')).toBe(
      'https://api.example.com/api/public/badges/payments.svg',
    );
    expect(img.attributes('alt')).toBe('soc 2 badge');
    const embed = wrapper.findComponent({ name: 'FilterBadgeEmbed' });
    expect(embed.props()).toEqual({ label: 'soc 2', slug: 'payments' });
  });

  it('shows nothing for a badge that is not published', () => {
    const wrapper = mountDialog(
      filter({ enabled: false, label: 'soc 2', slug: 'payments' }),
    );
    expect(wrapper.find('[data-testid="badge-embed-dialog"]').exists()).toBe(
      false,
    );
  });
});
