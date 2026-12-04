import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { shallowRef } from 'vue';
import type { Dashboard } from '@/stores/filters';
import type { Control, SystemComponent, SystemSecurityPlan } from '@/oscal';

const dashboards = shallowRef<Dashboard[]>([]);
const systemSecurityPlans = shallowRef<SystemSecurityPlan[]>([]);

const mocks = vi.hoisted(() => ({
  confirmRequire: vi.fn(),
  toastAdd: vi.fn(),
  refreshDashboards: vi.fn(),
  deleteDashboard: vi.fn(),
  query: {} as Record<string, string>,
  replace: vi.fn(),
}));

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: mocks.query }),
  useRouter: () => ({ replace: mocks.replace }),
}));

vi.mock('@/composables/usePermissions', () => ({
  usePermissions: () => ({ can: () => true, permissionTooltip: () => '' }),
}));

vi.mock('primevue/useconfirm', () => ({
  useConfirm: () => ({ require: mocks.confirmRequire }),
}));

vi.mock('primevue/usetoast', () => ({
  useToast: () => ({ add: mocks.toastAdd }),
}));

vi.mock('@/composables/axios', () => ({
  useDataApi: (url?: string | null) => {
    if (url === '/api/filters') {
      return { data: dashboards, execute: mocks.refreshDashboards };
    }
    if (url === '/api/oscal/system-security-plans') {
      return { data: systemSecurityPlans };
    }
    if (url === null) {
      return { execute: mocks.deleteDashboard };
    }
    throw new Error(`Unexpected useDataApi call: ${url}`);
  },
}));

vi.mock('@/views/dashboard/DashboardChart.vue', () => ({
  default: {
    name: 'DashboardChart',
    template: '<div class="dashboard-chart" />',
  },
}));

vi.mock('@/views/dashboard/partials/FilterEditModal.vue', () => ({
  default: {
    name: 'FilterEditModal',
    props: ['visible', 'dashboard'],
    emits: ['saved', 'update:visible'],
    template:
      '<div v-if="visible" class="edit-modal">{{ dashboard?.name }}</div>',
  },
}));

vi.mock('@/components/filters/FilterBadgeEmbedDialog.vue', () => ({
  default: {
    name: 'FilterBadgeEmbedDialog',
    props: ['visible', 'filter'],
    template:
      '<div v-if="visible" class="embed-dialog">{{ filter?.badge?.slug }}</div>',
  },
}));

import IndexView from '../IndexView.vue';

function makeDashboard(
  name: string,
  sspId: string | null = null,
  overrides: Partial<Pick<Dashboard, 'controls' | 'components'>> = {},
): Dashboard {
  return {
    id: name,
    uuid: name,
    name,
    sspId,
    filter: {} as Dashboard['filter'],
    controls: [],
    components: [],
    ...overrides,
  };
}

function makeSsp(uuid: string, title: string): SystemSecurityPlan {
  return {
    uuid,
    metadata: { title } as SystemSecurityPlan['metadata'],
  } as SystemSecurityPlan;
}

function makeControl(id: string, title: string): Control {
  return { id, title } as Control;
}

function makeComponent(uuid: string, title: string): SystemComponent {
  return { uuid, title } as SystemComponent;
}

function mountView() {
  return mount(IndexView, {
    global: {
      stubs: {
        PageHeader: { template: '<h1><slot /></h1>' },
        PageSubHeader: { template: '<p><slot /></p>' },
        Chip: { props: ['label'], template: '<span>{{ label }}</span>' },
        Message: { template: '<div><slot /></div>' },
        PrimaryButton: {
          emits: ['click'],
          template: '<button @click="$emit(\'click\')"><slot /></button>',
        },
        SecondaryButton: {
          emits: ['click'],
          template: '<button @click="$emit(\'click\')"><slot /></button>',
        },
        RouterLink: { props: ['to'], template: '<a><slot /></a>' },
        // A native <select> would coerce the `null` (Global) option's value to the
        // string "null" on round-trip; emit the real option value instead via buttons.
        // There are three Select instances on the page (scope/control/component), so
        // options are keyed by the select's own id to keep them distinguishable.
        Select: {
          props: ['id', 'modelValue', 'options'],
          emits: ['update:modelValue'],
          template: `<div>
            <button
              v-for="option in options"
              :key="String(option.value)"
              :data-testid="id + '-option-' + String(option.value)"
              @click="$emit('update:modelValue', option.value)"
            >{{ option.label }}</button>
          </div>`,
        },
      },
    },
  });
}

describe('Dashboard IndexView (Filters table)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dashboards.value = [];
    systemSecurityPlans.value = [];
    mocks.query = {};
  });

  it('renders a row per filter with its scope label', () => {
    dashboards.value = [
      makeDashboard('Global filter'),
      makeDashboard('Scoped filter', 'ssp-1'),
    ];
    systemSecurityPlans.value = [makeSsp('ssp-1', 'Payments SSP')];

    const wrapper = mountView();

    const globalRow = wrapper.find('[data-testid="filter-row-Global filter"]');
    const scopedRow = wrapper.find('[data-testid="filter-row-Scoped filter"]');
    expect(globalRow.text()).toContain('Global filter');
    expect(globalRow.text()).toContain('Global');
    expect(scopedRow.text()).toContain('Payments SSP');
  });

  it('marks filters whose badge is published', () => {
    dashboards.value = [
      {
        ...makeDashboard('Published'),
        badge: { enabled: true, label: 'compliance', slug: 'published' },
      },
      {
        ...makeDashboard('Reserved'),
        badge: { enabled: false, label: 'compliance', slug: 'reserved' },
      },
      makeDashboard('Older API'),
    ];

    const wrapper = mountView();

    expect(
      wrapper.find('[data-testid="badge-published-Published"]').exists(),
    ).toBe(true);
    expect(
      wrapper.find('[data-testid="badge-published-Reserved"]').exists(),
    ).toBe(false);
    expect(
      wrapper.find('[data-testid="badge-published-Older API"]').exists(),
    ).toBe(false);
  });

  it('shows the empty-state message when there are no filters', () => {
    const wrapper = mountView();
    expect(wrapper.text()).toContain('No Filters Found');
  });

  it('filters the filter list by scope', async () => {
    dashboards.value = [
      makeDashboard('Global filter'),
      makeDashboard('Payments filter', 'ssp-1'),
      makeDashboard('Billing filter', 'ssp-2'),
    ];
    systemSecurityPlans.value = [
      makeSsp('ssp-1', 'Payments SSP'),
      makeSsp('ssp-2', 'Billing SSP'),
    ];

    const wrapper = mountView();

    // Defaults to showing every filter, regardless of scope.
    expect(
      wrapper.find('[data-testid="filter-row-Global filter"]').exists(),
    ).toBe(true);
    expect(
      wrapper.find('[data-testid="filter-row-Payments filter"]').exists(),
    ).toBe(true);
    expect(
      wrapper.find('[data-testid="filter-row-Billing filter"]').exists(),
    ).toBe(true);

    // Selecting "Global" shows only unscoped filters.
    await wrapper
      .find('[data-testid="scope-filter-option-null"]')
      .trigger('click');
    expect(
      wrapper.find('[data-testid="filter-row-Global filter"]').exists(),
    ).toBe(true);
    expect(
      wrapper.find('[data-testid="filter-row-Payments filter"]').exists(),
    ).toBe(false);
    expect(
      wrapper.find('[data-testid="filter-row-Billing filter"]').exists(),
    ).toBe(false);

    // Selecting a specific SSP shows only that SSP's filters.
    await wrapper
      .find('[data-testid="scope-filter-option-ssp-1"]')
      .trigger('click');
    expect(
      wrapper.find('[data-testid="filter-row-Global filter"]').exists(),
    ).toBe(false);
    expect(
      wrapper.find('[data-testid="filter-row-Payments filter"]').exists(),
    ).toBe(true);
    expect(
      wrapper.find('[data-testid="filter-row-Billing filter"]').exists(),
    ).toBe(false);

    // Selecting "All Scopes" again restores every filter.
    await wrapper
      .find('[data-testid="scope-filter-option-all"]')
      .trigger('click');
    expect(
      wrapper.find('[data-testid="filter-row-Global filter"]').exists(),
    ).toBe(true);
    expect(
      wrapper.find('[data-testid="filter-row-Payments filter"]').exists(),
    ).toBe(true);
    expect(
      wrapper.find('[data-testid="filter-row-Billing filter"]').exists(),
    ).toBe(true);
  });

  it('shows a distinct message when filters exist but none match the selected scope', async () => {
    dashboards.value = [makeDashboard('Global filter')];
    systemSecurityPlans.value = [makeSsp('ssp-1', 'Payments SSP')];

    const wrapper = mountView();
    await wrapper
      .find('[data-testid="scope-filter-option-ssp-1"]')
      .trigger('click');

    expect(wrapper.text()).toContain('No Filters Match These Filters');
    expect(wrapper.text()).not.toContain('No Filters Found');
    expect(
      wrapper.find('[data-testid="filter-row-Global filter"]').exists(),
    ).toBe(false);
  });

  it('filters the filter list by control', async () => {
    dashboards.value = [
      makeDashboard('AC filter', null, {
        controls: [makeControl('AC-1', 'Access Control Policy')],
      }),
      makeDashboard('AU filter', null, {
        controls: [makeControl('AU-1', 'Audit Policy')],
      }),
      makeDashboard('No controls filter'),
    ];

    const wrapper = mountView();

    expect(
      wrapper.find('[data-testid="control-filter-option-AC-1"]').exists(),
    ).toBe(true);
    expect(
      wrapper.find('[data-testid="control-filter-option-AU-1"]').exists(),
    ).toBe(true);

    await wrapper
      .find('[data-testid="control-filter-option-AC-1"]')
      .trigger('click');

    expect(wrapper.find('[data-testid="filter-row-AC filter"]').exists()).toBe(
      true,
    );
    expect(wrapper.find('[data-testid="filter-row-AU filter"]').exists()).toBe(
      false,
    );
    expect(
      wrapper.find('[data-testid="filter-row-No controls filter"]').exists(),
    ).toBe(false);

    await wrapper
      .find('[data-testid="control-filter-option-all"]')
      .trigger('click');

    expect(wrapper.find('[data-testid="filter-row-AC filter"]').exists()).toBe(
      true,
    );
    expect(wrapper.find('[data-testid="filter-row-AU filter"]').exists()).toBe(
      true,
    );
    expect(
      wrapper.find('[data-testid="filter-row-No controls filter"]').exists(),
    ).toBe(true);
  });

  it('filters the filter list by component', async () => {
    dashboards.value = [
      makeDashboard('API filter', null, {
        components: [makeComponent('comp-api', 'API Gateway')],
      }),
      makeDashboard('DB filter', null, {
        components: [makeComponent('comp-db', 'Database')],
      }),
    ];

    const wrapper = mountView();

    await wrapper
      .find('[data-testid="component-filter-option-comp-db"]')
      .trigger('click');

    expect(wrapper.find('[data-testid="filter-row-API filter"]').exists()).toBe(
      false,
    );
    expect(wrapper.find('[data-testid="filter-row-DB filter"]').exists()).toBe(
      true,
    );
  });

  it('combines scope, control, and component filters', async () => {
    dashboards.value = [
      makeDashboard('Match', 'ssp-1', {
        controls: [makeControl('AC-1', 'Access Control Policy')],
        components: [makeComponent('comp-api', 'API Gateway')],
      }),
      makeDashboard('Wrong scope', 'ssp-2', {
        controls: [makeControl('AC-1', 'Access Control Policy')],
        components: [makeComponent('comp-api', 'API Gateway')],
      }),
      makeDashboard('Wrong control', 'ssp-1', {
        controls: [makeControl('AU-1', 'Audit Policy')],
        components: [makeComponent('comp-api', 'API Gateway')],
      }),
    ];
    systemSecurityPlans.value = [
      makeSsp('ssp-1', 'Payments SSP'),
      makeSsp('ssp-2', 'Billing SSP'),
    ];

    const wrapper = mountView();

    await wrapper
      .find('[data-testid="scope-filter-option-ssp-1"]')
      .trigger('click');
    await wrapper
      .find('[data-testid="control-filter-option-AC-1"]')
      .trigger('click');
    await wrapper
      .find('[data-testid="component-filter-option-comp-api"]')
      .trigger('click');

    expect(wrapper.find('[data-testid="filter-row-Match"]').exists()).toBe(
      true,
    );
    expect(
      wrapper.find('[data-testid="filter-row-Wrong scope"]').exists(),
    ).toBe(false);
    expect(
      wrapper.find('[data-testid="filter-row-Wrong control"]').exists(),
    ).toBe(false);
  });

  it('loads the dashboard chart only when a row is expanded', async () => {
    dashboards.value = [makeDashboard('Global filter')];
    const wrapper = mountView();

    expect(wrapper.find('.dashboard-chart').exists()).toBe(false);

    await wrapper
      .find('[data-testid="filter-row-Global filter"]')
      .trigger('click');

    expect(
      wrapper.find('[data-testid="filter-chart-Global filter"]').exists(),
    ).toBe(true);
    expect(wrapper.find('.dashboard-chart').exists()).toBe(true);
  });

  it('opens the edit modal for the clicked filter', async () => {
    dashboards.value = [makeDashboard('Global filter')];
    const wrapper = mountView();

    expect(wrapper.find('.edit-modal').exists()).toBe(false);

    const editButton = wrapper
      .findAll('button')
      .find((b) => b.text() === 'Edit');
    await editButton!.trigger('click');

    const modal = wrapper.find('.edit-modal');
    expect(modal.exists()).toBe(true);
    expect(modal.text()).toContain('Global filter');
  });

  it('asks for confirmation before deleting a filter', async () => {
    dashboards.value = [makeDashboard('Global filter')];
    const wrapper = mountView();

    const deleteButton = wrapper
      .findAll('button')
      .find((b) => b.text() === 'Delete');
    await deleteButton!.trigger('click');

    expect(mocks.confirmRequire).toHaveBeenCalledOnce();
    expect(mocks.confirmRequire.mock.calls[0][0].header).toBe('Delete Filter');
  });

  it('warns that deleting a filter with a published badge breaks its URL', async () => {
    dashboards.value = [
      {
        ...makeDashboard('Payments'),
        badge: { enabled: true, label: 'compliance', slug: 'payments' },
      },
    ];
    const wrapper = mountView();

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Delete')!
      .trigger('click');

    const message = mocks.confirmRequire.mock.calls[0][0].message;
    expect(message).toContain('delete the Payments filter');
    expect(message).toContain(
      'Its public badge at /api/public/badges/payments.svg will stop working',
    );
    expect(message).toContain('its slug will be released');
  });

  it('does not mention a badge when deleting a filter whose badge is not published', async () => {
    dashboards.value = [
      {
        ...makeDashboard('Reserved'),
        badge: { enabled: false, label: 'compliance', slug: 'reserved' },
      },
    ];
    const wrapper = mountView();

    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Delete')!
      .trigger('click');

    expect(mocks.confirmRequire.mock.calls[0][0].message).toBe(
      'Are you sure you want to delete the Reserved filter ?',
    );
  });

  describe('badge embed dialog', () => {
    function published(name: string, slug = name.toLowerCase()): Dashboard {
      return {
        ...makeDashboard(name),
        badge: { enabled: true, label: 'compliance', slug },
      };
    }

    // The edit modal saved: the list is fetched again, with `after` as the filter.
    async function saveEdit(
      wrapper: ReturnType<typeof mountView>,
      after: Dashboard,
    ) {
      mocks.refreshDashboards.mockImplementation(async () => {
        dashboards.value = [after];
        return { data: { value: { data: [after] } } };
      });
      await wrapper
        .findAll('button')
        .find((b) => b.text() === 'Edit')!
        .trigger('click');
      wrapper.findComponent({ name: 'FilterEditModal' }).vm.$emit('saved');
      await flushPromises();
    }

    it('opens from the Public badge tag, without toggling the row', async () => {
      dashboards.value = [published('Payments')];
      const wrapper = mountView();
      expect(wrapper.find('.embed-dialog').exists()).toBe(false);

      const tag = wrapper.find('[data-testid="badge-published-Payments"]');
      expect(tag.element.tagName).toBe('BUTTON');
      expect(tag.attributes('type')).toBe('button');
      expect(tag.text()).toBe('Public badge');
      await tag.trigger('click');

      expect(wrapper.find('.embed-dialog').text()).toBe('payments');
      expect(
        wrapper.find('[data-testid="filter-chart-Payments"]').exists(),
      ).toBe(false);
    });

    it('opens after an edit publishes the badge', async () => {
      dashboards.value = [makeDashboard('Payments')];
      const wrapper = mountView();

      await saveEdit(wrapper, published('Payments'));

      expect(mocks.refreshDashboards).toHaveBeenCalledOnce();
      expect(wrapper.find('.embed-dialog').text()).toBe('payments');
    });

    it('opens after an edit changes the slug of a published badge', async () => {
      dashboards.value = [published('Payments')];
      const wrapper = mountView();

      await saveEdit(wrapper, published('Payments', 'payments-eu'));

      expect(wrapper.find('.embed-dialog').text()).toBe('payments-eu');
    });

    it('stays closed after an edit that leaves the published badge alone', async () => {
      dashboards.value = [published('Payments')];
      const wrapper = mountView();

      await saveEdit(wrapper, { ...published('Payments'), name: 'Payments' });

      expect(mocks.refreshDashboards).toHaveBeenCalledOnce();
      expect(wrapper.find('.embed-dialog').exists()).toBe(false);
    });

    it('opens for the filter the create page names, and drops the query', async () => {
      mocks.query = { badge: 'Payments', other: 'x' };
      dashboards.value = [makeDashboard('Billing'), published('Payments')];
      const wrapper = mountView();
      await flushPromises();

      expect(mocks.replace).toHaveBeenCalledWith({ query: { other: 'x' } });
      expect(wrapper.find('.embed-dialog').text()).toBe('payments');
    });

    it('waits for the list before opening for the created filter', async () => {
      mocks.query = { badge: 'Payments' };
      dashboards.value = undefined as unknown as Dashboard[];
      const wrapper = mountView();
      expect(wrapper.find('.embed-dialog').exists()).toBe(false);

      dashboards.value = [published('Payments')];
      await flushPromises();
      expect(wrapper.find('.embed-dialog').text()).toBe('payments');
    });
  });
});
