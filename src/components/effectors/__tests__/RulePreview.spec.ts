import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import RulePreview from '../RulePreview.vue';
import {
  resetApiMock,
  respondWith,
  sent,
} from '@/composables/effectors/__tests__/apiMock';
import type { RuleInput } from '@/types/effectors';

vi.mock(
  '@/composables/axios',
  () => import('@/composables/effectors/__tests__/apiMock'),
);

const input: RuleInput = {
  name: 'R',
  description: '',
  trigger: { source: 'evidence', when: 'subject.status == "not-satisfied"' },
  actions: [
    {
      effector: { agent: 'ag', action: 'notify' },
      target: { expr: '"slack-channel:#" + subject.labels["team_owner"]' },
    },
  ],
};

const body = {
  data: {
    evaluated: 12,
    matched: 2,
    truncated: false,
    'duration-ms': 7,
    'when-cost': { min: 2, max: 9 },
    subjects: [
      {
        id: '11111111-aaaa',
        title: 'Branch protection on repo-1',
        document: { labels: { team_owner: 'payments' }, review_deadline: 'x' },
      },
    ],
    actions: [
      {
        index: 0,
        effector: {
          agent: 'ag',
          'agent-name': 'platform-notify',
          action: 'notify',
        },
        'effector-status': 'pending-verify',
        status: 'degraded',
        cost: { min: 3, max: 3 },
        'no-target': 1,
        targets: [
          {
            identity: 'slack-channel:#payments',
            subjects: ['s1'],
            allowed: true,
            effect: {
              'repeat-count': 0,
              action: {
                'rule-action-id': 'ra1',
                'effector-action': 'notify',
                params: { show_labels: true },
              },
            },
          },
          {
            identity: 'slack-channel:#random',
            subjects: ['s2'],
            allowed: false,
            error: 'not allowed by notify',
          },
        ],
      },
    ],
    errors: [
      {
        'subject-id': '22222222-bbbb',
        'action-index': 0,
        expression: 'subject.labels["team_owner"]',
        error: 'no such key: team_owner',
      },
    ],
    warnings: ['target expressions returned nothing for 1 subject'],
  },
};

beforeEach(() => resetApiMock());

describe('RulePreview', () => {
  it('runs the preview on demand and shows matches, targets and errors', async () => {
    respondWith(() => ({ body }));
    const wrapper = mount(RulePreview, { props: { input: () => input } });
    expect(sent).toHaveLength(0);
    await wrapper.find('[data-test="preview-run"]').trigger('click');
    await flushPromises();
    expect(sent[0].url).toBe('/api/rules/preview');
    expect(sent[0].body).toMatchObject({
      trigger: { when: 'subject.status == "not-satisfied"' },
    });
    const summary = wrapper.find('[data-test="preview-summary"]').text();
    expect(summary).toContain('2 of 12');
    expect(summary).toContain('7 ms');
    expect(summary).toContain('2–9');
    expect(wrapper.text()).toContain('webhook pending-verify');
    // Registration of the action, and the targets its checks reject.
    expect(
      wrapper.find('[data-test="preview-action-registration"]').text(),
    ).toBe('degraded');
    expect(wrapper.find('[data-test="preview-action-rejected"]').text()).toBe(
      '1 rejected',
    );
    expect(wrapper.text()).toContain('1 subject(s) resolved to no target');
    const targets = wrapper.findAll('[data-test="preview-target"]');
    expect(targets[0].attributes('data-allowed')).toBe('true');
    expect(targets[1].attributes('data-allowed')).toBe('false');
    expect(targets[1].text()).toContain('not allowed by notify');
    expect(wrapper.find('[data-test="preview-errors"]').text()).toContain(
      'action 1 target',
    );
    // The subject document keeps its keys.
    expect(wrapper.find('[data-test="json-block"]').text()).toContain(
      '"team_owner": "payments"',
    );
    // The effect document is shown as the effector receives it.
    const effect = targets[0].find('[data-test="json-block"]').text();
    expect(effect).toContain('"rule-action-id": "ra1"');
    expect(effect).toContain('"repeat-count": 0');
    expect(effect).toContain('"show_labels": true');
    expect(effect).not.toContain('ruleActionId');
    expect(wrapper.find('[data-test="preview-warnings"]').text()).toContain(
      'returned nothing',
    );
  });

  it('reports 422 field errors to the parent', async () => {
    respondWith(() => ({
      status: 422,
      body: { errors: { 'trigger.when': 'line 1, col 9: undefined field' } },
    }));
    const wrapper = mount(RulePreview, { props: { input: () => input } });
    await wrapper.find('[data-test="preview-run"]').trigger('click');
    await flushPromises();
    expect(wrapper.emitted('field-errors')?.at(-1)).toEqual([
      { 'trigger.when': 'line 1, col 9: undefined field' },
    ]);
    expect(wrapper.find('[data-test="preview-invalid"]').exists()).toBe(true);
  });

  it('shows a 403 message', async () => {
    respondWith(() => ({
      status: 403,
      body: { errors: { body: 'saving a rule over evidence needs read' } },
    }));
    const wrapper = mount(RulePreview, { props: { input: () => input } });
    await wrapper.find('[data-test="preview-run"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-test="preview-message"]').text()).toContain(
      'needs read',
    );
    // Not a validation result: the parent keeps its field errors.
    expect(wrapper.emitted('field-errors')).toBeUndefined();
  });

  it('drops a result that comes back after the effect was edited', async () => {
    let answer!: (res: { status: number; body: unknown }) => void;
    respondWith(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    const current = ref(input);
    const wrapper = mount(RulePreview, {
      props: { input: () => current.value },
    });
    await wrapper.find('[data-test="preview-run"]').trigger('click');
    // The user fixes `when` while the preview of the old one runs.
    current.value = {
      ...input,
      trigger: { ...input.trigger, when: 'subject.status == "ok"' },
    };
    await nextTick();
    answer({
      status: 422,
      body: { errors: { 'trigger.when': 'line 1, col 9: undefined field' } },
    });
    await flushPromises();
    expect(wrapper.emitted('field-errors')).toBeUndefined();
    expect(wrapper.find('[data-test="preview-invalid"]').exists()).toBe(false);
    expect(wrapper.find('[data-test="preview-summary"]').exists()).toBe(false);
    // A preview of the input as it is now reports again.
    respondWith(() => ({ body }));
    await wrapper.find('[data-test="preview-run"]').trigger('click');
    await flushPromises();
    expect(wrapper.emitted('field-errors')?.at(-1)).toEqual([{}]);
    expect(wrapper.find('[data-test="preview-summary"]').exists()).toBe(true);
  });

  it('clears its results when the effect changes', async () => {
    respondWith(() => ({
      status: 422,
      body: { errors: { 'trigger.when': 'line 1, col 9: undefined field' } },
    }));
    const current = ref(input);
    const wrapper = mount(RulePreview, {
      props: { input: () => current.value },
    });
    await wrapper.find('[data-test="preview-run"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-test="preview-invalid"]').exists()).toBe(true);
    const emitted = wrapper.emitted('field-errors')?.length;
    current.value = {
      ...input,
      trigger: { ...input.trigger, when: 'subject.status == "ok"' },
    };
    await nextTick();
    expect(wrapper.find('[data-test="preview-invalid"]').exists()).toBe(false);
    // The parent keeps its errors: a reset reports nothing.
    expect(wrapper.emitted('field-errors')?.length).toBe(emitted);
  });

  it('calls a registered action "registered" and shows no rejected badge when all pass', async () => {
    const action = body.data.actions[0];
    respondWith(() => ({
      body: {
        data: {
          ...body.data,
          actions: [
            {
              ...action,
              status: 'ok',
              targets: action.targets.filter((t) => t.allowed),
            },
          ],
        },
      },
    }));
    const wrapper = mount(RulePreview, { props: { input: () => input } });
    await wrapper.find('[data-test="preview-run"]').trigger('click');
    await flushPromises();
    expect(
      wrapper.find('[data-test="preview-action-registration"]').text(),
    ).toBe('registered');
    expect(wrapper.find('[data-test="preview-action-rejected"]').exists()).toBe(
      false,
    );
  });
});
