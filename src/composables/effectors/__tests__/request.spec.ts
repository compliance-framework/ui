import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useEffectorRequest } from '../request';
import {
  EFFECT_STOP_PATHS,
  PREVIEW_STOP_PATHS,
  RULE_ACTION_REQUEST_STOP_PATHS,
  RULE_STOP_PATHS,
} from '../stopPaths';
import { resetApiMock, respondWith, sent } from './apiMock';
import type { Effect, Rule, RulePreview } from '@/types/effectors';

vi.mock('@/composables/axios', () => import('./apiMock'));

beforeEach(() => resetApiMock());

describe('useEffectorRequest', () => {
  it('sends kebab-case bodies and reads camelCased data', async () => {
    respondWith(() => ({
      body: { data: { id: 'a1', 'max-repeats': 2, 'updated-at': 't' } },
    }));
    const { run } = useEffectorRequest<{
      maxRepeats: number;
      updatedAt: string;
    }>('POST');
    const out = await run('/api/rules/r1/actions', {
      data: { maxRepeats: 2, target: { identity: 'x:y' } },
    });
    expect(sent[0]).toMatchObject({
      method: 'POST',
      url: '/api/rules/r1/actions',
      body: { 'max-repeats': 2, target: { identity: 'x:y' } },
    });
    expect(out).toMatchObject({ maxRepeats: 2, updatedAt: 't' });
  });

  it('keeps keys verbatim below request and response stop paths', async () => {
    const params = { show_labels: true, on: { repeated: { replyText: 'x' } } };
    respondWith(() => ({
      body: { data: { 'max-repeats': 1, params } },
    }));
    const { run } = useEffectorRequest<{
      maxRepeats: number;
      params: unknown;
    }>('PUT', ['data.params'], RULE_ACTION_REQUEST_STOP_PATHS);
    const out = await run('/api/rules/r1/actions/a1', {
      data: { maxRepeats: 1, params },
    });
    expect(sent[0].body).toEqual({ 'max-repeats': 1, params });
    expect(sent[0].stopPaths).toEqual(['data.params']);
    expect(out).toEqual({ maxRepeats: 1, params });
  });

  it('drops empty query parameters and sends no body without data', async () => {
    respondWith(() => ({ body: { data: [] } }));
    const { run } = useEffectorRequest<unknown[]>('GET');
    await run('/api/rules', {
      params: { source: undefined, enabled: false, state: '' },
    });
    expect(sent[0].params).toEqual({ enabled: false });
    expect(sent[0].body).toBeUndefined();
  });
});

describe('stop paths', () => {
  const document = { labels: { team_owner: 'payments' }, review_deadline: 'd' };

  it('keep subject documents and the effect document verbatim in a preview', async () => {
    const effect = {
      'repeat-count': 0,
      action: { 'rule-action-id': 'a1', params: { show_labels: true } },
      trigger: { subjects: [{ id: 's1', 'matched-since': 't', document }] },
      applied: { refs: { message_ts: '1' } },
    };
    respondWith(() => ({
      body: {
        data: {
          'duration-ms': 1,
          subjects: [{ id: 's1', document }],
          actions: [{ 'no-target': 0, targets: [{ effect }] }],
        },
      },
    }));
    const { run } = useEffectorRequest<RulePreview>('POST', PREVIEW_STOP_PATHS);
    const out = await run('/api/rules/preview', { data: {} });
    expect(out?.durationMs).toBe(1);
    expect(out?.subjects[0].document).toEqual(document);
    expect(out?.actions[0].noTarget).toBe(0);
    expect(out?.actions[0].targets[0].effect).toEqual(effect);
  });

  it('keep refs and the delivered document verbatim on an effect', async () => {
    const webhook = {
      type: 'effect.apply',
      'agent-id': 'ag',
      effect: {
        'repeat-count': 1,
        action: { 'rule-action-id': 'a1', 'max-repeats': 3, params: {} },
        links: { ui_link: 'https://x' },
      },
    };
    respondWith(() => ({
      body: {
        data: {
          'rule-action-id': 'a1',
          applied: { refs: { message_ts: '1' } },
          document: webhook,
        },
      },
    }));
    const { run } = useEffectorRequest<Effect>('GET', EFFECT_STOP_PATHS);
    const out = await run('/api/effects/e1');
    expect(out?.ruleActionId).toBe('a1');
    expect(out?.applied?.refs).toEqual({ message_ts: '1' });
    expect(out?.document).toEqual(webhook);
  });

  it('keep action params verbatim on a rule', async () => {
    const params = { show_labels: true };
    respondWith(() => ({
      body: { data: { actions: [{ 'max-repeats': 1, params }] } },
    }));
    const { run } = useEffectorRequest<Rule>('GET', RULE_STOP_PATHS);
    const out = await run('/api/rules/r1');
    expect(out?.actions[0].maxRepeats).toBe(1);
    expect(out?.actions[0].params).toEqual(params);
  });
});
