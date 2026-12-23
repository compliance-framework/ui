import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { defineComponent, nextTick, ref, type Ref } from 'vue';
import ProfileControlsView from '../ProfileControlsView.vue';

type Loadable = { data: Ref<unknown>; isLoading: Ref<boolean> };

const api = vi.hoisted(() => ({
  imports: undefined as unknown as Loadable,
  backmatter: undefined as unknown as Loadable,
}));

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { id: 'profile-1' } }),
}));

vi.mock('primevue/usetoast', () => ({
  useToast: () => ({ add: vi.fn() }),
}));

vi.mock('primevue/useconfirm', () => ({
  useConfirm: () => ({ require: vi.fn() }),
}));

vi.mock('@/composables/usePermissions', () => ({
  usePermissions: () => ({
    can: () => true,
    permissionTooltip: () => '',
  }),
}));

vi.mock('@/composables/axios', async () => {
  const { ref } = await import('vue');
  return {
    decamelizeKeys: (input: unknown) => input,
    useDataApi: (url: string | null) => {
      if (url === '/api/oscal/profiles/profile-1/imports') {
        return { ...api.imports, execute: vi.fn() };
      }
      if (url === '/api/oscal/profiles/profile-1/back-matter') {
        return { ...api.backmatter, execute: vi.fn() };
      }
      return { data: ref(undefined), isLoading: ref(false), execute: vi.fn() };
    },
  };
});

const ProfileControlGroupsStub = defineComponent({
  name: 'ProfileControlGroups',
  props: { groups: Array, catalog: String },
  template: '<div />',
});

const imports = [
  {
    href: '#resource-1',
    includeControls: [{ withIds: ['ac-1'] }],
    excludeControls: [],
  },
];

const backmatter = {
  resources: [
    {
      uuid: 'resource-1',
      title: 'Delivery catalog',
      rlinks: [{ href: '#catalog-1', mediaType: 'application/ccf+oscal+json' }],
    },
  ],
};

function mountView() {
  api.imports = { data: ref(undefined), isLoading: ref(true) };
  api.backmatter = { data: ref(undefined), isLoading: ref(true) };
  return mount(ProfileControlsView, {
    global: {
      stubs: {
        CollapsableGroup: {
          template: '<div><slot name="header" /><slot /></div>',
        },
        ProfileControlGroups: ProfileControlGroupsStub,
        PrimaryButton: true,
        PageHeader: true,
        CatalogImportDialog: true,
      },
      directives: { tooltip: () => {} },
    },
  });
}

async function resolve(source: Loadable, value: unknown) {
  source.data.value = value;
  source.isLoading.value = false;
  await nextTick();
}

function catalogProps(wrapper: ReturnType<typeof mountView>) {
  return wrapper
    .findAllComponents(ProfileControlGroupsStub)
    .map((group) => group.props('catalog'));
}

describe('ProfileControlsView', () => {
  it('resolves the import catalog when back-matter loads after imports', async () => {
    const wrapper = mountView();

    await resolve(api.imports, imports);
    await resolve(api.backmatter, backmatter);
    await flushPromises();

    expect(catalogProps(wrapper)).toEqual(['catalog-1', 'catalog-1']);
  });

  it('resolves the import catalog when imports load after back-matter', async () => {
    const wrapper = mountView();

    await resolve(api.backmatter, backmatter);
    await resolve(api.imports, imports);
    await flushPromises();

    expect(catalogProps(wrapper)).toEqual(['catalog-1', 'catalog-1']);
  });

  it('gives the control group editors empty lists when the API leaves them out', async () => {
    const wrapper = mountView();

    await resolve(api.imports, [
      { href: '#resource-1', includeControls: [{}] },
    ]);
    await resolve(api.backmatter, backmatter);
    await flushPromises();

    const groups = wrapper
      .findAllComponents(ProfileControlGroupsStub)
      .map((group) => group.props('groups'));
    expect(groups).toEqual([[{ withIds: [] }], []]);
  });
});
