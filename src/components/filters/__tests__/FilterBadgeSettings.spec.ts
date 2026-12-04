import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FilterBadge } from '@/stores/filters';

const perms = vi.hoisted(() => ({ publish: true, evidenceRead: true }));
const get = vi.hoisted(() => vi.fn());
const toastAdd = vi.hoisted(() => vi.fn());

vi.mock('@/composables/usePermissions', () => ({
  usePermissions: () => ({
    can: (resource: string, action: string) => {
      if (resource === 'filter' && action === 'publish') return perms.publish;
      if (resource === 'evidence' && action === 'read') {
        return perms.evidenceRead;
      }
      return true;
    },
  }),
}));

vi.mock('@/composables/axios', () => ({
  useAuthenticatedInstance: () => ({ get }),
}));

vi.mock('@/stores/config', () => ({
  useConfigStore: () => ({
    getConfig: async () => ({ API_URL: 'https://api.example.com' }),
  }),
}));

vi.mock('primevue/usetoast', () => ({
  useToast: () => ({ add: toastAdd }),
}));

import FilterBadgeSettings from '../FilterBadgeSettings.vue';
import { renderBadgeSvg, svgDataUri } from '@/utils/badge-svg';

// What the API serves for the saved label "soc 2" of a failing filter.
const SVG = renderBadgeSvg('soc 2', 'failing');

function mountSettings(
  saved: FilterBadge,
  badge: FilterBadge = { ...saved },
  filterId: string | null = 'f-1',
): VueWrapper {
  const wrapper: VueWrapper = mount(FilterBadgeSettings, {
    props: {
      filterId: filterId ?? undefined,
      filterName: 'Payments Service',
      saved,
      modelValue: badge,
      'onUpdate:modelValue': (value: FilterBadge) =>
        wrapper.setProps({ modelValue: value }),
    },
    global: {
      stubs: {
        Message: { template: '<div><slot /></div>' },
        SecondaryButton: {
          template: '<button type="button"><slot /></button>',
        },
      },
    },
  });
  return wrapper;
}

function previewSrc(wrapper: VueWrapper): string | undefined {
  return wrapper.find('[data-testid="badge-preview-image"]').attributes('src');
}

function caption(wrapper: VueWrapper): string {
  return wrapper.find('[data-testid="badge-preview-caption"]').text();
}

function lastModel(wrapper: VueWrapper): FilterBadge {
  const emitted = wrapper.emitted('update:modelValue') ?? [];
  return emitted[emitted.length - 1]?.[0] as FilterBadge;
}

const unpublished: FilterBadge = {
  enabled: false,
  label: 'compliance',
  slug: null,
};
const published: FilterBadge = {
  enabled: true,
  label: 'soc 2',
  slug: 'payments',
};

describe('FilterBadgeSettings', () => {
  beforeEach(() => {
    perms.publish = true;
    perms.evidenceRead = true;
    get.mockReset();
    get.mockResolvedValue({ data: SVG });
    toastAdd.mockReset();
  });

  it('previews the saved filter as an image from the authenticated SVG endpoint', async () => {
    const wrapper = mountSettings(unpublished);
    await flushPromises();

    expect(get).toHaveBeenCalledWith('/api/filters/f-1/badge.svg', {
      responseType: 'text',
    });
    const img = wrapper.find('[data-testid="badge-preview-image"]');
    expect(img.attributes('src')).toBe(
      `data:image/svg+xml;charset=utf-8,${encodeURIComponent(SVG)}`,
    );
  });

  it('renders the label with an unknown state without evidence:read', async () => {
    perms.evidenceRead = false;
    const wrapper = mountSettings(unpublished);
    await flushPromises();

    expect(get).not.toHaveBeenCalled();
    expect(previewSrc(wrapper)).toBe(
      svgDataUri(renderBadgeSvg('compliance', 'unknown')),
    );
    expect(caption(wrapper)).toMatch(/permission to read evidence/);
  });

  it('offers a retry when the preview fails, rendering the label meanwhile', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    get.mockRejectedValueOnce(new Error('boom'));
    const wrapper = mountSettings(published);
    await flushPromises();

    expect(previewSrc(wrapper)).toBe(
      svgDataUri(renderBadgeSvg('soc 2', 'unknown')),
    );
    await wrapper
      .find('[data-testid="badge-preview-error"] button')
      .trigger('click');
    await flushPromises();
    expect(get).toHaveBeenCalledTimes(2);
    expect(previewSrc(wrapper)).toBe(svgDataUri(SVG));
    expect(wrapper.find('[data-testid="badge-preview-error"]').exists()).toBe(
      false,
    );
  });

  it('previews an edited label live, with the saved filter state', async () => {
    const wrapper = mountSettings(published);
    await flushPromises();
    expect(previewSrc(wrapper)).toBe(svgDataUri(SVG));
    expect(caption(wrapper)).toBe('Current state');

    await wrapper.find('[data-testid="badge-label"]').setValue('  pci dss ');
    expect(previewSrc(wrapper)).toBe(
      svgDataUri(renderBadgeSvg('pci dss', 'failing')),
    );
    expect(caption(wrapper)).toBe('Unsaved label, current state');
    expect(
      wrapper
        .find('[data-testid="badge-preview-image"]')
        .attributes('data-source'),
    ).toBe('client');

    // Back to the saved label (whitespace aside): the server's render again.
    await wrapper.find('[data-testid="badge-label"]').setValue('soc 2 ');
    expect(previewSrc(wrapper)).toBe(svgDataUri(SVG));
    expect(caption(wrapper)).toBe('Current state');
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('works without a saved filter: no server preview and no embed', async () => {
    const wrapper = mountSettings(
      unpublished,
      { enabled: true, label: 'soc 2', slug: 'payments' },
      null,
    );
    await flushPromises();

    expect(get).not.toHaveBeenCalled();
    expect(previewSrc(wrapper)).toBe(
      svgDataUri(renderBadgeSvg('soc 2', 'unknown')),
    );
    expect(caption(wrapper)).toMatch(/once the filter is saved/);
    expect(wrapper.find('[data-testid="badge-embed"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="badge-publishing"]').exists()).toBe(
      true,
    );
  });

  it('suggests the slug from the name as currently typed', async () => {
    const wrapper = mountSettings(unpublished);
    await wrapper.setProps({ filterName: 'Billing Team' });
    await wrapper.find('[data-testid="badge-enabled"]').setValue(true);

    expect(lastModel(wrapper).slug).toBe('billing-team');
  });

  it('suggests a slug from the filter name when publishing without one', async () => {
    const wrapper = mountSettings(unpublished);
    await wrapper.find('[data-testid="badge-enabled"]').setValue(true);

    expect(lastModel(wrapper)).toEqual({
      enabled: true,
      label: 'compliance',
      slug: 'payments-service',
    });
    expect(wrapper.find('[data-testid="badge-publishing"]').exists()).toBe(
      true,
    );
  });

  it('shows why a slug is invalid, and requires one to publish', async () => {
    const wrapper = mountSettings(unpublished, {
      enabled: true,
      label: 'compliance',
      slug: 'Bad Slug',
    });
    expect(wrapper.find('[data-testid="badge-slug-error"]').text()).toMatch(
      /lowercase/,
    );

    await wrapper.find('[data-testid="badge-slug"]').setValue('');
    expect(lastModel(wrapper).slug).toBeNull();
    expect(wrapper.find('[data-testid="badge-slug-error"]').text()).toMatch(
      /needs a URL slug/,
    );
  });

  it('disables the settings without filter:publish', () => {
    perms.publish = false;
    const wrapper = mountSettings(published);

    expect(wrapper.find('[data-testid="badge-no-permission"]').exists()).toBe(
      true,
    );
    for (const id of ['badge-enabled', 'badge-label', 'badge-slug']) {
      expect(
        (wrapper.find(`[data-testid="${id}"]`).element as HTMLInputElement)
          .disabled,
      ).toBe(true);
    }
  });

  it('warns that renaming the slug breaks the published URL', async () => {
    const wrapper = mountSettings(published);
    await flushPromises();
    expect(wrapper.find('[data-testid="badge-releasing-slug"]').exists()).toBe(
      false,
    );

    await wrapper.find('[data-testid="badge-slug"]').setValue('payments-eu');
    expect(
      wrapper.find('[data-testid="badge-releasing-slug"]').text(),
    ).toContain('https://api.example.com/api/public/badges/payments.svg');
  });

  it('explains that disabling keeps the slug reserved', async () => {
    const wrapper = mountSettings(published);
    await wrapper.find('[data-testid="badge-enabled"]').setValue(false);

    expect(lastModel(wrapper)).toEqual({ ...published, enabled: false });
    expect(wrapper.find('[data-testid="badge-unpublishing"]').exists()).toBe(
      true,
    );
    expect(wrapper.find('[data-testid="badge-releasing-slug"]').exists()).toBe(
      false,
    );
  });

  it('gives the public URL and a Markdown embed of a published badge', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const wrapper = mountSettings(published);
    await flushPromises();

    const url = 'https://api.example.com/api/public/badges/payments.svg';
    expect(wrapper.find('[data-testid="badge-public-url"]').text()).toBe(url);
    expect(wrapper.find('[data-testid="badge-markdown"]').text()).toBe(
      `![soc 2](${url})`,
    );

    await wrapper.find('[data-testid="badge-copy-markdown"]').trigger('click');
    await flushPromises();
    expect(writeText).toHaveBeenCalledWith(`![soc 2](${url})`);
    expect(toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({ severity: 'success' }),
    );
  });

  it('gives no embed for an unpublished badge', async () => {
    const wrapper = mountSettings({ ...published, enabled: false });
    await flushPromises();
    expect(wrapper.find('[data-testid="badge-embed"]').exists()).toBe(false);
  });

  it('leaves the label length to the validator, not maxlength', () => {
    // Browsers count UTF-16 units for maxlength; the API counts code points, so a
    // valid label of 64 emoji would be cut off.
    const wrapper = mountSettings(published);

    expect(
      wrapper.find('[data-testid="badge-label"]').attributes('maxlength'),
    ).toBeUndefined();
    expect(
      wrapper.find('[data-testid="badge-slug"]').attributes('maxlength'),
    ).toBe('63');
  });

  it('only notes that renaming an unpublished slug releases it', async () => {
    const reserved: FilterBadge = { ...published, enabled: false };
    const wrapper = mountSettings(reserved);
    await flushPromises();

    await wrapper.find('[data-testid="badge-slug"]').setValue('payments-eu');

    const note = wrapper.find('[data-testid="badge-releasing-slug"]').text();
    expect(note).toContain('the reserved slug payments is released');
    expect(note).toContain('another filter can claim it');
    expect(note).not.toContain('stops working');
    expect(note).not.toContain('Embeds');
  });

  it('gives only the release note when unpublishing and clearing the slug', async () => {
    const wrapper = mountSettings(published);
    await flushPromises();

    await wrapper.find('[data-testid="badge-enabled"]').setValue(false);
    await wrapper.find('[data-testid="badge-slug"]').setValue('');

    expect(lastModel(wrapper)).toEqual({
      ...published,
      enabled: false,
      slug: null,
    });
    expect(wrapper.find('[data-testid="badge-unpublishing"]').exists()).toBe(
      false,
    );
    expect(
      wrapper.find('[data-testid="badge-releasing-slug"]').text(),
    ).toContain('https://api.example.com/api/public/badges/payments.svg');
  });

  it('takes back the suggested slug when Publish is unticked', async () => {
    const wrapper = mountSettings(unpublished);
    const toggle = wrapper.find('[data-testid="badge-enabled"]');

    await toggle.setValue(true);
    expect(lastModel(wrapper).slug).toBe('payments-service');
    await toggle.setValue(false);

    expect(lastModel(wrapper)).toEqual(unpublished);
    expect(
      (wrapper.find('[data-testid="badge-slug"]').element as HTMLInputElement)
        .value,
    ).toBe('');
  });

  it('keeps a cleared slug cleared when a suggestion is ticked and unticked', async () => {
    const wrapper = mountSettings(published);
    await flushPromises();
    const toggle = wrapper.find('[data-testid="badge-enabled"]');

    await wrapper.find('[data-testid="badge-slug"]').setValue('');
    await toggle.setValue(false);
    await toggle.setValue(true);
    expect(lastModel(wrapper).slug).toBe('payments-service');
    await toggle.setValue(false);

    expect(lastModel(wrapper)).toEqual({
      ...published,
      enabled: false,
      slug: null,
    });
  });

  it('keeps a slug the user typed when Publish is unticked', async () => {
    const wrapper = mountSettings(unpublished);
    const toggle = wrapper.find('[data-testid="badge-enabled"]');

    await toggle.setValue(true);
    await wrapper.find('[data-testid="badge-slug"]').setValue('payments-eu');
    await toggle.setValue(false);

    expect(lastModel(wrapper)).toEqual({
      ...unpublished,
      slug: 'payments-eu',
    });
  });
});
