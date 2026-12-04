import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, ref, type PropType } from 'vue';
import type { Dashboard, FilterBadge } from '@/stores/filters';
import { FilterParser } from '@/parsers/labelfilter';
import { DEFAULT_FILTER_BADGE } from '@/utils/filter-badge';

const perms = vi.hoisted(() => ({ publish: true }));

vi.mock('@/stores/config', () => ({
  useConfigStore: () => ({
    filterComponentLinkingEnabled: false,
    getConfig: async () => ({}),
  }),
}));

vi.mock('@/composables/usePermissions', () => ({
  usePermissions: () => ({
    can: (resource: string, action: string) =>
      resource === 'filter' && action === 'publish' ? perms.publish : true,
    permissionTooltip: () => '',
  }),
}));

vi.mock('@/composables/axios', () => ({
  useAuthenticatedInstance: () => ({ get: vi.fn() }),
  useDataApi: (url?: string | null) => {
    if (
      url === '/api/oscal/catalogs' ||
      url === '/api/oscal/system-security-plans'
    ) {
      return { data: ref([]) };
    }
    return { execute: vi.fn() };
  },
}));

import FilterForm from '../FilterForm.vue';

// Stands in for the settings: "set" emits whatever settings the test put in `next`.
const next: { value: FilterBadge | null } = { value: null };
const BadgeSettingsStub = defineComponent({
  props: {
    modelValue: { type: Object as PropType<FilterBadge>, required: true },
    saved: { type: Object as PropType<FilterBadge>, required: true },
    filterId: { type: String, default: undefined },
    filterName: { type: String, required: true },
  },
  emits: ['update:modelValue'],
  template:
    '<button type="button" data-testid="set-badge" @click="$emit(\'update:modelValue\', next())" />',
  methods: { next: () => next.value },
});

function makeDashboard(badge?: FilterBadge): Dashboard {
  return {
    id: 'd1',
    name: 'Payments findings',
    sspId: null,
    filter: new FilterParser('team=payments').parse(),
    controls: [],
    components: [],
    ...(badge ? { badge } : {}),
  };
}

function mountForm(dashboard: Dashboard | null) {
  return mount(FilterForm, {
    props: { dashboard, submitLabel: 'Save', initialFilter: 'team=payments' },
    global: {
      directives: { tooltip: { mounted: () => undefined } },
      stubs: {
        FilterBadgeSettings: BadgeSettingsStub,
        Select: { template: '<div />' },
        MultiSelect: { template: '<div />' },
        Message: { template: '<div><slot /></div>' },
        PrimaryButton: {
          props: ['disabled'],
          template:
            '<button type="submit" :disabled="disabled"><slot /></button>',
        },
      },
    },
  });
}

async function submitted(wrapper: ReturnType<typeof mountForm>) {
  await flushPromises();
  await wrapper.find('form').trigger('submit');
  return wrapper.emitted('submit')?.[0]?.[0] as
    Record<string, unknown> | undefined;
}

const published: FilterBadge = {
  enabled: true,
  label: 'compliance',
  slug: 'payments',
};

describe('FilterForm badge settings', () => {
  beforeEach(() => {
    perms.publish = true;
    next.value = null;
  });

  it('has no badge settings for an API without badges', () => {
    const wrapper = mountForm(makeDashboard());
    expect(wrapper.find('[data-testid="set-badge"]').exists()).toBe(false);
  });

  it('passes the stored settings to the badge settings', () => {
    const wrapper = mountForm(makeDashboard(published));
    const settings = wrapper.findComponent(BadgeSettingsStub);
    expect(settings.props('saved')).toEqual(published);
    expect(settings.props('modelValue')).toEqual(published);
    expect(settings.props('filterId')).toBe('d1');
  });

  it('leaves unchanged settings out, so they need no publish permission', async () => {
    const payload = await submitted(mountForm(makeDashboard(published)));
    expect(payload).toBeDefined();
    expect(payload!.badge).toBeUndefined();
    expect(JSON.parse(JSON.stringify(payload))).not.toHaveProperty('badge');
  });

  it('sends changed settings whole, normalized', async () => {
    const wrapper = mountForm(makeDashboard(published));
    next.value = { enabled: false, label: '  soc 2 ', slug: 'payments' };
    await wrapper.find('[data-testid="set-badge"]').trigger('click');

    expect((await submitted(wrapper))!.badge).toEqual({
      enabled: false,
      label: 'soc 2',
      slug: 'payments',
    });
  });

  it('will not save invalid settings', async () => {
    const wrapper = mountForm(makeDashboard(published));
    next.value = { enabled: true, label: 'compliance', slug: null };
    await wrapper.find('[data-testid="set-badge"]').trigger('click');

    expect(
      (wrapper.find('button[type="submit"]').element as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(await submitted(wrapper)).toBeUndefined();
  });

  it('says who may change the selection of a published badge', () => {
    perms.publish = false;
    expect(
      mountForm(makeDashboard(published))
        .find('[data-testid="published-selection-note"]')
        .exists(),
    ).toBe(true);
    expect(
      mountForm(makeDashboard({ ...published, enabled: false }))
        .find('[data-testid="published-selection-note"]')
        .exists(),
    ).toBe(false);
  });

  describe('when creating a filter', () => {
    it('shows the settings, starting from the defaults', () => {
      const settings = mountForm(null).findComponent(BadgeSettingsStub);
      expect(settings.exists()).toBe(true);
      expect(settings.props('saved')).toEqual(DEFAULT_FILTER_BADGE);
      expect(settings.props('modelValue')).toEqual(DEFAULT_FILTER_BADGE);
      expect(settings.props('filterId')).toBeUndefined();
    });

    it('sends no badge by default, so it needs no publish permission', async () => {
      perms.publish = false;
      const payload = await submitted(mountForm(null));
      expect(payload).toBeDefined();
      expect(JSON.parse(JSON.stringify(payload))).not.toHaveProperty('badge');
    });

    it('sends the badge, normalized, when it is set', async () => {
      const wrapper = mountForm(null);
      next.value = { enabled: true, label: ' soc 2 ', slug: 'payments' };
      await wrapper.find('[data-testid="set-badge"]').trigger('click');

      expect((await submitted(wrapper))!.badge).toEqual({
        enabled: true,
        label: 'soc 2',
        slug: 'payments',
      });
    });

    it('will not create with invalid settings', async () => {
      const wrapper = mountForm(null);
      next.value = { enabled: true, label: 'compliance', slug: null };
      await wrapper.find('[data-testid="set-badge"]').trigger('click');

      expect(await submitted(wrapper)).toBeUndefined();
    });

    it('suggests the slug from the name being typed', async () => {
      const wrapper = mountForm(null);
      await wrapper.find('input').setValue('Billing Team');
      expect(wrapper.findComponent(BadgeSettingsStub).props('filterName')).toBe(
        'Billing Team',
      );
    });
  });

  it('suggests the slug from the edited name, not the stored one', async () => {
    const wrapper = mountForm(makeDashboard(published));
    await wrapper.find('input').setValue('Renamed');
    expect(wrapper.findComponent(BadgeSettingsStub).props('filterName')).toBe(
      'Renamed',
    );
  });
});
