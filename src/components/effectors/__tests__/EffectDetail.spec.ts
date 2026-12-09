import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import EffectDetail from '../EffectDetail.vue';
import { effect } from './fixtures';
import type { Effect } from '@/types/effectors';

const stubs = {
  RouterLink: {
    props: ['to'],
    template: '<a :data-to="JSON.stringify(to)"><slot /></a>',
  },
};

const full: Effect = {
  ...effect,
  applied: {
    generation: 3,
    status: 'failed',
    message: 'channel not found',
    links: [
      { rel: 'message', href: 'https://slack.example/m/1', title: 'Message' },
    ],
    refs: { message_ts: '17.1' },
    at: '2026-01-01T00:00:00Z',
  },
  document: {
    type: 'effect.apply',
    effect: {
      id: 'e1',
      generation: 4,
      transition: 'updated',
      state: 'active',
      rule: { id: 'r1', name: 'Payments alerts', kind: 'state' },
      'repeat-count': 0,
      action: {
        'rule-action-id': 'a1',
        'effector-action': 'notify-platform',
        effect: 'notify',
        params: { show_labels: true },
      },
      target: {
        identity: 'slack-channel:#platform',
        scheme: 'slack-channel',
        value: '#platform',
      },
      trigger: {
        source: 'evidence',
        subjects: [
          {
            id: 's1',
            title: 'Branch protection',
            'matched-since': '2026-01-01T00:00:00Z',
            document: { labels: { team_owner: 'payments', _agent: 'a1' } },
          },
        ],
      },
      exceptions: [],
    },
  },
};

describe('EffectDetail', () => {
  it('shows status, message, links, refs and subjects with all labels', () => {
    const wrapper = mount(EffectDetail, {
      props: {
        effect: full,
        history: [
          {
            generation: 4,
            transition: 'updated',
            state: 'active',
            entered: ['s2'],
            left: [],
            repeatCount: 0,
            at: '2026-01-01T00:00:00Z',
          },
        ],
        deliveries: [
          {
            generation: 4,
            webhookId: 'w-123456789',
            attempt: 2,
            statusCode: 503,
            error: 'unavailable',
            at: '2026-01-01T00:00:00Z',
          },
        ],
      },
      global: { stubs },
    });
    expect(wrapper.text()).toContain('effect Payments alerts');
    expect(wrapper.find('[data-test="effect-generations"]').text()).toBe(
      'generation 4, last reported 3 (failed)',
    );
    // Active, but the last report failed.
    expect(wrapper.find('[data-test="effect-failed-report"]').text()).toBe(
      "Active, but the effector's last report failed: nothing may have been applied.",
    );
    expect(wrapper.text()).toContain('Held by the agent');
    expect(wrapper.find('[data-test="effect-held"]').text()).toContain(
      'until it reports a final status for the current generation',
    );
    const applied = wrapper.find('[data-test="effect-applied"]');
    expect(applied.text()).toContain('failed');
    expect(applied.text()).toContain('channel not found');
    const link = wrapper.find('[data-test="effect-link"]');
    expect(link.attributes('href')).toBe('https://slack.example/m/1');
    expect(link.attributes('target')).toBe('_blank');
    expect(link.attributes('rel')).toContain('noopener');
    expect(applied.text()).toContain('"message_ts": "17.1"');

    const subjects = wrapper.findAll('[data-test="effect-subject"]');
    expect(subjects).toHaveLength(2);
    expect(subjects[0].text()).toContain('Branch protection');
    expect(JSON.parse(subjects[0].find('a').attributes('data-to')!)).toEqual({
      name: 'evidence:history',
      params: { uuid: 's1' },
    });
    // `_` labels are shown too (not LabelList, which hides them).
    expect(
      subjects[0].findAll('[data-test="subject-label"]').map((l) => l.text()),
    ).toEqual(['team_owner=payments', '_agent=a1']);
    expect(wrapper.find('[data-test="effect-history"]').text()).toContain('+1');
    const deliveries = wrapper.find('[data-test="effect-deliveries"]').text();
    expect(deliveries).toContain('503');
    expect(deliveries).toContain('unavailable');
    expect(wrapper.find('[data-test="effect-redeliver"]').exists()).toBe(false);
    // The effect document is shown as the effector receives it.
    const document = wrapper.findAll('[data-test="json-block"]').at(-1)!.text();
    expect(document).toContain('"rule-action-id": "a1"');
    expect(document).toContain('"repeat-count": 0');
    expect(document).toContain('"show_labels": true');
    expect(document).not.toContain('ruleActionId');
  });

  it('shows that the agent did not get a generation, with the reason verbatim', () => {
    const at = new Date(Date.now() - 5 * 60_000).toISOString();
    const wrapper = mount(EffectDetail, {
      props: {
        effect: {
          ...effect,
          deliveryFailed: {
            generation: 4,
            at,
            reason: 'agent answered 421: wrong-recipient',
          },
        },
        canRedeliver: true,
      },
      global: { stubs },
    });
    const block = wrapper.find('[data-test="effect-delivery-failed"]');
    expect(block.exists()).toBe(true);
    expect(block.text()).toContain("The agent didn't get generation 4.");
    expect(block.text()).toContain('It picks it up when it next starts');
    expect(block.text()).toContain('Redeliver sends it now');
    expect(block.text()).toContain('5m ago');
    expect(
      block.find('[data-test="effect-delivery-failed-reason"]').text(),
    ).toBe('agent answered 421: wrong-recipient');
  });

  it('names who can re-send a failed delivery when Redeliver is not offered', () => {
    const wrapper = mount(EffectDetail, {
      props: {
        effect: {
          ...effect,
          deliveryFailed: {
            generation: 4,
            at: '2026-01-01T00:00:00Z',
            reason: 'retries ran out after 24h',
          },
        },
      },
      global: { stubs },
    });
    const block = wrapper.find('[data-test="effect-delivery-failed"]');
    expect(block.text()).not.toContain('Redeliver sends it now');
    expect(block.text()).toContain('someone who can edit the effect');
  });

  it('shows no delivery failure when there is none', () => {
    const wrapper = mount(EffectDetail, {
      props: { effect: full, canRedeliver: true },
      global: { stubs },
    });
    expect(wrapper.find('[data-test="effect-delivery-failed"]').exists()).toBe(
      false,
    );
  });

  it('emits redeliver when allowed', async () => {
    const wrapper = mount(EffectDetail, {
      props: { effect, canRedeliver: true },
      global: { stubs },
    });
    await wrapper.find('[data-test="effect-redeliver"]').trigger('click');
    expect(wrapper.emitted('redeliver')).toHaveLength(1);
  });
});
