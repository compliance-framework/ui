import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProfileControlGroups from '../ProfileControlGroups.vue';

const api = vi.hoisted(() => ({
  execute: undefined as unknown as ReturnType<typeof vi.fn>,
}));

vi.mock('@/composables/axios', async () => {
  const { ref } = await import('vue');
  return {
    useDataApi: () => {
      api.execute = vi.fn(async () => ({
        data: ref({ data: { groups: [] } }),
      }));
      return { execute: api.execute };
    },
  };
});

const stubs = {
  CollapsableGroup: true,
  PrimaryButton: true,
  ProfileControlEditor: true,
};

function requestedUrls(): string[] {
  return api.execute.mock.calls.map((call) => call[0] as string);
}

describe('ProfileControlGroups', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'time').mockImplementation(() => {});
    vi.spyOn(console, 'timeEnd').mockImplementation(() => {});
  });

  it('requests no catalog while the parent has not resolved one', async () => {
    mount(ProfileControlGroups, {
      props: { groups: [], catalog: undefined },
      global: { stubs },
    });
    await flushPromises();

    expect(requestedUrls()).toEqual([]);
  });

  it('requests the catalog once the parent resolves it after mount', async () => {
    const wrapper = mount(ProfileControlGroups, {
      props: { groups: [], catalog: undefined },
      global: { stubs },
    });
    await flushPromises();

    await wrapper.setProps({ catalog: 'cat-1' });
    await flushPromises();

    expect(requestedUrls()).toEqual(['/api/oscal/catalogs/cat-1/full']);
  });
});
