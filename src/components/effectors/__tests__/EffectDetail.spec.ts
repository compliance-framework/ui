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
    expect(wrapper.text()).toContain('rule Payments alerts');
    expect(wrapper.find('[data-test="effect-generations"]').text()).toBe(
      '4 / 3',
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

  it('emits redeliver when allowed', async () => {
    const wrapper = mount(EffectDetail, {
      props: { effect, canRedeliver: true },
      global: { stubs },
    });
    await wrapper.find('[data-test="effect-redeliver"]').trigger('click');
    expect(wrapper.emitted('redeliver')).toHaveLength(1);
  });
});
