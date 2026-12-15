import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { nextTick, ref, toValue, type MaybeRefOrGetter } from 'vue';
import ProfileControlGroups from '../ProfileControlGroups.vue';

const state = vi.hoisted(() => ({
  catalogUUIDs: undefined as unknown,
}));

vi.mock('@/composables/useControlList', () => ({
  createControlList: (catalogUUIDs: MaybeRefOrGetter<string[]>) => {
    state.catalogUUIDs = catalogUUIDs;
    return { controls: ref([]) };
  },
}));

const stubs = {
  CollapsableGroup: true,
  PrimaryButton: true,
  ProfileControlEditor: true,
};

function catalogIds(): string[] {
  return toValue(state.catalogUUIDs as MaybeRefOrGetter<string[]>);
}

describe('ProfileControlGroups', () => {
  it('asks for no catalog while the parent has not resolved one', () => {
    mount(ProfileControlGroups, {
      props: { groups: [], catalog: undefined },
      global: { stubs },
    });

    expect(catalogIds()).toEqual([]);
  });

  it('follows the catalog prop when it is resolved after mount', async () => {
    const wrapper = mount(ProfileControlGroups, {
      props: { groups: [], catalog: undefined },
      global: { stubs },
    });

    await wrapper.setProps({ catalog: 'cat-1' });
    await nextTick();

    expect(catalogIds()).toEqual(['cat-1']);
  });
});
