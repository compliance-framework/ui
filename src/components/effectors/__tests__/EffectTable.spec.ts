import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import EffectTable from '../EffectTable.vue';
import { effect } from './fixtures';

const stubs = {
  RouterLink: {
    props: ['to'],
    template: '<a :data-to="JSON.stringify(to)"><slot /></a>',
  },
};

describe('EffectTable', () => {
  it('shows target, state, applied status, subjects and generations', () => {
    const wrapper = mount(EffectTable, {
      props: {
        effects: [effect],
        actions: [
          {
            id: 'a1',
            effector: {
              agent: 'ag',
              agentName: 'platform-notify',
              action: 'notify-platform',
            },
            target: { identity: 'x:y' },
            status: 'ok',
            createdAt: '',
            updatedAt: '',
          },
        ],
      },
      global: { stubs },
    });
    const row = wrapper.find('[data-test="effect-row"]');
    expect(row.text()).toContain('slack-channel:#platform');
    expect(row.text()).toContain('platform-notify / notify-platform');
    expect(row.text()).toContain('active');
    expect(row.text()).toContain('applied');
    expect(row.find('[data-test="effect-generation"]').text()).toBe('4 / 3');
    expect(JSON.parse(row.find('a').attributes('data-to')!)).toEqual({
      name: 'admin-rule-effect',
      params: { id: 'r1', effectId: 'e1' },
    });
  });

  it('filters by state', async () => {
    const wrapper = mount(EffectTable, {
      props: { effects: [] },
      global: { stubs },
    });
    expect(wrapper.find('[data-test="effects-empty"]').exists()).toBe(true);
    const options = wrapper
      .findAll('[data-test="effect-state-filter"] option')
      .map((o) => o.attributes('value'));
    // `disabled` is a transition, not a state: the API would never match it.
    expect(options).toEqual(['', 'pending', 'active', 'finished', 'inactive']);
    await wrapper.find('[data-test="effect-state-filter"]').setValue('pending');
    expect(wrapper.emitted('update:state')?.[0]).toEqual(['pending']);
  });
});
