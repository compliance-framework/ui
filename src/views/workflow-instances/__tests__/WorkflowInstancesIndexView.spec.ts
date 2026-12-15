import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { reactive, ref } from 'vue';
import WorkflowInstancesIndexView from '../WorkflowInstancesIndexView.vue';

const { listInstances, listDefinitions } = vi.hoisted(() => ({
  listInstances: vi.fn(async () => undefined),
  listDefinitions: vi.fn(async () => undefined),
}));

const systemStore = reactive({
  system: {} as { securityPlan?: { uuid: string } },
});

vi.mock('@/stores/system', () => ({
  useSystemStore: () => systemStore,
}));

vi.mock('@/composables/workflows', () => ({
  useWorkflowInstances: () => ({
    instances: ref([]),
    instancesLoaded: ref(true),
    listInstances,
    deleteInstance: vi.fn(),
  }),
  useWorkflowDefinitions: () => ({
    definitions: ref([]),
    listDefinitions,
  }),
  useWorkflowExecutions: () => ({
    startExecution: vi.fn(),
  }),
}));

vi.mock('@/composables/usePermissions', () => ({
  usePermissions: () => ({ can: () => true, permissionTooltip: () => '' }),
}));

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

const stubs = {
  NoActiveSystem: {
    props: ['subject'],
    template: '<div data-testid="no-active-system" :data-subject="subject" />',
  },
  PageHeader: { template: '<h1><slot /></h1>' },
  PageSubHeader: { template: '<p><slot /></p>' },
  PrimaryButton: { template: '<button><slot /></button>' },
  SecondaryButton: { template: '<button><slot /></button>' },
  RouterLink: { template: '<a><slot /></a>' },
  RouterLinkButton: { template: '<a><slot /></a>' },
  Select: { template: '<select />' },
  Badge: { template: '<span><slot /></span>' },
  Dialog: { template: '<div />' },
  WorkflowInstanceCreateForm: { template: '<div />' },
};

function mountView() {
  return mount(WorkflowInstancesIndexView, { global: { stubs } });
}

describe('WorkflowInstancesIndexView', () => {
  beforeEach(() => {
    listInstances.mockClear();
    listDefinitions.mockClear();
    systemStore.system = {};
  });

  it('shows the shared no-system empty state and loads nothing without an active system', async () => {
    const wrapper = mountView();
    await flushPromises();

    const empty = wrapper.find('[data-testid="no-active-system"]');
    expect(empty.exists()).toBe(true);
    expect(empty.attributes('data-subject')).toBe('workflow instances');
    expect(listInstances).not.toHaveBeenCalled();
    expect(listDefinitions).not.toHaveBeenCalled();
  });

  it('lists the instances of the active system instead of the empty state', async () => {
    systemStore.system = { securityPlan: { uuid: 'ssp-1' } };

    const wrapper = mountView();
    await flushPromises();

    expect(wrapper.find('[data-testid="no-active-system"]').exists()).toBe(
      false,
    );
    expect(listInstances).toHaveBeenCalledWith(
      expect.objectContaining({ systemId: 'ssp-1' }),
    );
    expect(listDefinitions).toHaveBeenCalled();
  });
});
