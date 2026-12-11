import { afterEach, describe, expect, it } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import Dialog from '../Dialog.vue';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('Dialog (volt)', () => {
  it('names its icon-only close and maximize buttons', async () => {
    const wrapper = mount(Dialog, {
      props: { visible: true, header: 'Edit action', maximizable: true },
      global: { plugins: [[PrimeVue, { unstyled: true }]] },
      attachTo: document.body,
    });
    await flushPromises();
    const button = (name: string) =>
      document.body.querySelector(`button[aria-label="${name}"]`);
    expect(button('Close')).not.toBeNull();
    const maximize = button('Maximize') as HTMLButtonElement | null;
    expect(maximize).not.toBeNull();
    maximize!.click();
    await flushPromises();
    expect(button('Restore')).not.toBeNull();
    expect(button('Maximize')).toBeNull();
    wrapper.unmount();
  });
});
