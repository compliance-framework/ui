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
    expect(row.find('[data-test="effect-generation"]').text()).toBe(
      'generation 4, last reported 3 (applied)',
    );
    expect(JSON.parse(row.find('a').attributes('data-to')!)).toEqual({
      name: 'admin-effect-instance',
      params: { id: 'r1', effectId: 'e1' },
    });
  });

  it('marks the effects whose delivery failed', () => {
    const wrapper = mount(EffectTable, {
      props: {
        effects: [
          effect,
          {
            ...effect,
            id: 'e2',
            deliveryFailed: {
              generation: 4,
              at: '2026-01-01T00:00:00Z',
              reason: 'retries ran out after 24h',
            },
          },
        ],
        actions: [],
      },
      global: { stubs },
    });
    const [ok, failed] = wrapper.findAll('[data-test="effect-row"]');
    expect(ok.find('[data-test="effect-delivery-failed"]').exists()).toBe(
      false,
    );
    const tag = failed.find('[data-test="effect-delivery-failed"]');
    expect(tag.text()).toBe('delivery failed');
    expect(tag.attributes('title')).toContain('generation 4');
    expect(tag.attributes('title')).toContain('retries ran out after 24h');
    // The applied status stays visible next to the tag.
    expect(failed.text()).toContain('applied');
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

  it('says an instance is up to date, and flags a failed last report', () => {
    const wrapper = mount(EffectTable, {
      props: {
        effects: [
          {
            ...effect,
            id: 'e2',
            generation: 3,
            applied: { generation: 3, status: 'applied' },
          },
          {
            ...effect,
            id: 'e3',
            state: 'finished',
            generation: 3,
            applied: { generation: 3, status: 'failed' },
          },
        ],
      },
      global: { stubs },
    });
    const rows = wrapper.findAll('[data-test="effect-row"]');
    expect(rows[0].find('[data-test="effect-generation"]').text()).toBe(
      'up to date',
    );
    expect(rows[0].find('[data-test="effect-failed-report"]').exists()).toBe(
      false,
    );
    expect(rows[1].find('[data-test="effect-generation"]').text()).toBe(
      'generation 3, last reported 3 (failed)',
    );
    expect(
      rows[1].find('[data-test="effect-failed-report"]').attributes('title'),
    ).toBe(
      "Finished, but the effector's last report failed: nothing may have been applied.",
    );
  });
});
