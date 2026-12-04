import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ComponentDashboardsView from '../ComponentDashboardsView.vue';

const state = vi.hoisted(() => ({
  getSspId: undefined as undefined | (() => string | undefined),
  fetchBaselineEvidence: vi.fn(),
  // What every GET /api/filters returns, and the PUT /api/filters/{id} calls.
  dashboards: [] as unknown[],
  update: vi.fn(),
  updateConfig: undefined as undefined | Record<string, unknown>,
}));

vi.mock('@/composables/useBaselineEvidence', () => ({
  useBaselineEvidence: (getSspId: () => string | undefined) => {
    state.getSspId = getSspId;
    return { fetchBaselineEvidence: state.fetchBaselineEvidence };
  },
}));

vi.mock('@/composables/axios', async () => {
  const { ref } = await import('vue');
  return {
    useDataApi: (_url: unknown, config?: Record<string, unknown>) => {
      if (config?.method === 'PUT') {
        state.updateConfig = config;
        return { data: ref(undefined), execute: state.update };
      }
      return {
        data: ref(undefined),
        execute: vi.fn(async () => ({
          data: ref({ data: state.dashboards }),
        })),
      };
    },
    decamelizeKeys: vi.fn(),
  };
});

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('primevue/usetoast', () => ({ useToast: () => ({ add: vi.fn() }) }));

describe('ComponentDashboardsView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.dashboards = [];
    state.update.mockResolvedValue({});
    state.fetchBaselineEvidence.mockResolvedValue([
      { id: 'a', title: 'Repo check', labels: [{ name: 'repo', value: 'a' }] },
    ]);
  });

  it('loads the baseline evidence for its SSP when a filter is created', async () => {
    const wrapper = mount(ComponentDashboardsView, {
      props: {
        sspId: 'ssp-1',
        component: { uuid: 'comp-1', title: 'API' } as never,
      },
      global: {
        stubs: {
          BurgerMenu: {
            props: ['items'],
            template:
              '<button data-testid="create" @click="items[0].command()" />',
          },
          DashboardEvidenceCounter: true,
          FormInput: true,
          Select: true,
          PrimaryButton: true,
          SecondaryButton: true,
          Button: true,
        },
      },
    });
    await flushPromises();

    await wrapper.find('[data-testid="create"]').trigger('click');
    await flushPromises();

    expect(state.getSspId?.()).toBe('ssp-1');
    expect(state.fetchBaselineEvidence).toHaveBeenCalledTimes(1);
  });

  describe('linking and unlinking an existing filter', () => {
    const effective = {
      scope: {
        query: {
          operator: 'and',
          scopes: [
            { condition: { label: 'repo', operator: '=', value: 'a' } },
            { condition: { label: 'env', operator: '=', value: 'prod' } },
          ],
        },
      },
    };
    const base = {
      scope: { condition: { label: 'repo', operator: '=', value: 'a' } },
    };

    function mountView() {
      return mount(ComponentDashboardsView, {
        props: {
          sspId: 'ssp-1',
          component: { uuid: 'comp-1', title: 'API' } as never,
        },
        global: {
          stubs: {
            BurgerMenu: {
              props: ['items'],
              template:
                '<button data-testid="link-existing" @click="items[1].command()" />',
            },
            // Picks the first filter offered for linking.
            Select: {
              props: ['options'],
              emits: ['update:modelValue'],
              template:
                '<button type="button" data-testid="pick" @click="$emit(\'update:modelValue\', options[0])" />',
            },
            Button: {
              template: '<button type="button"><slot /></button>',
            },
            DashboardEvidenceCounter: true,
            FormInput: true,
            PrimaryButton: true,
            SecondaryButton: true,
          },
        },
      });
    }

    async function link(dashboard: Record<string, unknown>) {
      state.dashboards = [dashboard];
      const wrapper = mountView();
      await flushPromises();
      await wrapper.find('[data-testid="link-existing"]').trigger('click');
      await flushPromises();
      await wrapper.find('[data-testid="pick"]').trigger('click');
      await wrapper.find('form').trigger('submit');
      await flushPromises();
      expect(state.update).toHaveBeenCalledTimes(1);
      return state.update.mock.calls[0];
    }

    async function unlink(dashboard: Record<string, unknown>) {
      state.dashboards = [dashboard];
      const wrapper = mountView();
      await flushPromises();
      const button = wrapper
        .findAll('button')
        .find((b) => b.text() === 'Unlink');
      await button!.trigger('click');
      await flushPromises();
      expect(state.update).toHaveBeenCalledTimes(1);
      return state.update.mock.calls[0];
    }

    // "Link Existing" lists every filter (GET /api/filters has no sspId param), so a
    // filter bound to another SSP than the view's keeps that SSP, not the view's.
    it('keeps the SSP binding when linking an SSP-bound filter', async () => {
      const [url, { data }] = await link({
        id: 'f-1',
        name: 'Prod repos',
        sspId: 'ssp-other',
        filter: effective,
        controls: [],
        components: [{ uuid: 'comp-2' }],
      });

      expect(url).toBe('/api/filters/f-1');
      expect(data).toEqual({
        name: 'Prod repos',
        sspId: 'ssp-other',
        filter: effective,
        components: ['comp-2', 'comp-1'],
      });
    });

    it('keeps the SSP binding when unlinking an SSP-bound filter', async () => {
      const [url, { data }] = await unlink({
        id: 'f-1',
        name: 'Prod repos',
        sspId: 'ssp-other',
        filter: effective,
        controls: [],
        components: [{ uuid: 'comp-1' }, { uuid: 'comp-2' }],
      });

      expect(url).toBe('/api/filters/f-1');
      expect(data).toEqual({
        name: 'Prod repos',
        sspId: 'ssp-other',
        filter: effective,
        components: ['comp-2'],
      });
    });

    // A filter that follows its SSP's scope is sent with its own expression, so the
    // API keeps following it from the same base; followSspScope is omitted (kept).
    it('keeps a scope-following filter following the same base when linking', async () => {
      const [, { data }] = await link({
        id: 'f-2',
        name: 'Repo a',
        sspId: 'ssp-other',
        filter: effective,
        scopeBase: base,
        controls: [],
        components: [],
      });

      expect(data).toEqual({
        name: 'Repo a',
        sspId: 'ssp-other',
        filter: base,
        components: ['comp-1'],
      });
    });

    it('keeps a scope-following filter following the same base when unlinking', async () => {
      const [, { data }] = await unlink({
        id: 'f-2',
        name: 'Repo a',
        sspId: 'ssp-1',
        filter: effective,
        scopeBase: base,
        controls: [],
        components: [{ uuid: 'comp-1' }],
      });

      expect(data).toEqual({
        name: 'Repo a',
        sspId: 'ssp-1',
        filter: base,
        components: [],
      });
    });

    it('sends a global filter as global', async () => {
      const [, { data }] = await link({
        id: 'f-3',
        name: 'All repos',
        filter: base,
        controls: [],
        components: [],
      });

      expect(data).toEqual({
        name: 'All repos',
        sspId: null,
        filter: base,
        components: ['comp-1'],
      });
    });

    // The API binds sspId in camelCase; a kebab-casing transform would send ssp-id.
    it('sends the update body without kebab-casing its keys', () => {
      mountView();
      expect(state.updateConfig?.transformRequest).toBeUndefined();
    });
  });
});
