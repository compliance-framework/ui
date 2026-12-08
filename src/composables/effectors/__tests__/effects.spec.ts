import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useEffects } from '../useEffects';
import { useEffectorActions, groupByAgent } from '../useEffectorActions';
import { useAgentEffector, rulesFromConflict } from '../useAgentEffector';
import { resetApiMock, respondWith, sent } from './apiMock';
import type { EffectorAction } from '@/types/effectors';

vi.mock('@/composables/axios', () => import('./apiMock'));

const subjectDocument = {
  id: 's1',
  labels: { team_owner: 'payments', _agent: 'a1' },
  review_deadline: '2026-12-01T00:00:00Z',
};

beforeEach(() => resetApiMock());

describe('effector action params keep their keys', () => {
  it('on the effector action listing: schema, defaults and effective defaults', async () => {
    respondWith(() => ({
      body: {
        data: [
          {
            name: 'notify-channel',
            'agent-name': 'platform-notify',
            'accepted-schemes': [
              { name: 'slack-channel', 'value-pattern': '.+' },
            ],
            params: {
              schema: {
                type: 'object',
                additionalProperties: false,
                'x-ccf-order': ['show_labels', 'title'],
                properties: {
                  show_labels: { type: 'boolean', default: true },
                  title: {
                    type: 'string',
                    format: 'template',
                    'x-ccf-variables': [{ name: '.Rule', description: 'r' }],
                    'x-ccf-depends-on': 'show_labels',
                  },
                },
              },
              defaults: { show_labels: false },
              locked: ['show_labels'],
              'effective-defaults': {
                show_labels: false,
                on: { repeated: { reply: true } },
              },
            },
          },
        ],
      },
    }));
    const { listEffectorActions } = useEffectorActions();
    const [a] = await listEffectorActions();
    expect(a.agentName).toBe('platform-notify');
    expect(a.acceptedSchemes?.[0].valuePattern).toBe('.+');
    expect(Object.keys(a.params!.schema!)).toEqual([
      'type',
      'additionalProperties',
      'x-ccf-order',
      'properties',
    ]);
    expect(a.params!.schema!['x-ccf-order']).toEqual(['show_labels', 'title']);
    expect(a.params!.schema!.properties!.title['x-ccf-depends-on']).toBe(
      'show_labels',
    );
    expect(Object.keys(a.params!.schema!.properties!)).toEqual([
      'show_labels',
      'title',
    ]);
    expect(a.params!.schema!.properties!.title['x-ccf-variables']).toHaveLength(
      1,
    );
    expect(a.params!.defaults).toEqual({ show_labels: false });
    expect(a.params!.effectiveDefaults).toEqual({
      show_labels: false,
      on: { repeated: { reply: true } },
    });
  });
});

describe('useEffects', () => {
  it('keeps refs and the delivered document verbatim on an effect', async () => {
    respondWith(() => ({
      body: {
        data: {
          id: 'e1',
          'rule-action-id': 'a1',
          applied: { status: 'applied', refs: { message_ts: '1' } },
          'delivery-failed': {
            generation: 3,
            at: '2026-01-01T00:00:00Z',
            reason: 'agent answered 421: wrong-recipient',
          },
          document: {
            type: 'effect.apply',
            'agent-id': 'ag',
            effect: {
              'repeat-count': 2,
              trigger: { subjects: [{ id: 's1', document: subjectDocument }] },
              applied: { refs: { thread_ts: '2' } },
              links: { ui_link: 'https://x' },
            },
          },
        },
      },
    }));
    const { getEffect } = useEffects();
    const effect = await getEffect('e1');
    expect(effect?.ruleActionId).toBe('a1');
    expect(effect?.applied?.refs).toEqual({ message_ts: '1' });
    expect(effect?.deliveryFailed).toEqual({
      generation: 3,
      at: '2026-01-01T00:00:00Z',
      reason: 'agent answered 421: wrong-recipient',
    });
    expect(effect?.document?.effect?.trigger.subjects[0].document).toEqual(
      subjectDocument,
    );
    expect(effect?.document?.effect?.applied?.refs).toEqual({ thread_ts: '2' });
    expect(effect?.document?.effect?.links).toEqual({ ui_link: 'https://x' });
    expect(effect?.document?.['agent-id']).toBe('ag');
    expect(effect?.document?.effect?.['repeat-count']).toBe(2);
  });

  it('lists effects by state and redelivers', async () => {
    respondWith(() => ({ body: { data: [] } }));
    const { listRuleEffects, redeliverEffect } = useEffects();
    await listRuleEffects('r1', 'active');
    expect(sent[0]).toMatchObject({
      url: '/api/rules/r1/effects',
      params: { state: 'active', page: 1, limit: 100 },
    });
    await redeliverEffect('e1');
    expect(sent[1]).toMatchObject({
      method: 'POST',
      url: '/api/effects/e1/redeliver',
    });
  });

  it("lists every page of a rule's effects", async () => {
    respondWith((req) => {
      const page = Number(req.params?.page);
      return {
        body: {
          data: [{ id: `e${page}`, 'repeat-count': page }],
          total: 2,
          page,
          limit: 100,
          totalPages: 2,
        },
      };
    });
    const { listRuleEffects } = useEffects();
    const effects = await listRuleEffects('r1');
    expect(effects.map((e) => [e.id, e.repeatCount])).toEqual([
      ['e1', 1],
      ['e2', 2],
    ]);
    expect(sent.map((r) => r.params)).toEqual([
      { page: 1, limit: 100 },
      { page: 2, limit: 100 },
    ]);
  });
});

describe('useEffectorActions', () => {
  it('filters with kebab query keys', async () => {
    respondWith(() => ({ body: { data: [] } }));
    const { listEffectorActions } = useEffectorActions();
    await listEffectorActions({ kind: 'state', targetScheme: 'github-repo' });
    expect(sent[0].params).toEqual({
      kind: 'state',
      'target-scheme': 'github-repo',
    });
  });

  it('groups by agent name', () => {
    const a = (agent: string, agentName: string, name: string) =>
      ({ agent, agentName, name }) as EffectorAction;
    const groups = groupByAgent([
      a('2', 'zeta', 'b'),
      a('1', 'alpha', 'y'),
      a('1', 'alpha', 'x'),
    ]);
    expect(groups.map((g) => g.agentName)).toEqual(['alpha', 'zeta']);
    expect(groups[0].actions.map((x) => x.name)).toEqual(['x', 'y']);
  });
});

describe('useAgentEffector', () => {
  it('returns the rules from a 409 and retries with confirm', async () => {
    respondWith((req) =>
      req.params?.confirm === 'delete-rules'
        ? { status: 204, body: undefined }
        : {
            status: 409,
            // The API's shape: api.Error with the rules next to body.
            body: {
              errors: {
                body: '1 rule(s) use this agent',
                rules: [{ id: 'r1', name: 'R' }],
              },
            },
          },
    );
    const { deleteAgent } = useAgentEffector();
    expect(await deleteAgent('ag')).toEqual({
      deleted: false,
      rules: [{ id: 'r1', name: 'R' }],
    });
    expect(await deleteAgent('ag', true)).toEqual({ deleted: true });
    expect(sent[1].params).toEqual({ confirm: 'delete-rules' });
  });

  it('reads a 404 as agent not found, other errors as errors', async () => {
    const { getAgentEffector } = useAgentEffector();
    respondWith(() => ({
      status: 404,
      body: { errors: { body: 'agent not found' } },
    }));
    expect(await getAgentEffector('gone')).toBeNull();
    respondWith(() => ({ status: 500, body: { errors: { body: 'x' } } }));
    await expect(getAgentEffector('ag')).rejects.toThrow();
    respondWith(() => ({ body: { data: { status: 'not-set' } } }));
    expect(await getAgentEffector('ag')).toEqual({ status: 'not-set' });
  });

  it('sets the base URL as base-url', async () => {
    respondWith(() => ({ body: { data: { status: 'pending-verify' } } }));
    const { setBaseUrl } = useAgentEffector();
    await setBaseUrl('ag', 'https://agent.example');
    expect(sent[0]).toMatchObject({
      method: 'PUT',
      url: '/api/admin/agents/ag/effector',
      body: { 'base-url': 'https://agent.example' },
    });
  });

  it('reads the rules only from errors.rules of the 409', () => {
    expect(
      rulesFromConflict({
        errors: {
          body: '2 rule(s) use this agent',
          rules: [{ id: 'a', name: 'A' }, { id: 'b' }, null],
        },
      }),
    ).toEqual([
      { id: 'a', name: 'A' },
      { id: 'b', name: 'b' },
    ]);
    // Other shapes are not the api's and list no rules.
    expect(rulesFromConflict({ rules: [{ id: 'a', name: 'A' }] })).toEqual([]);
    expect(
      rulesFromConflict({ data: { rules: [{ id: 'a', name: 'A' }] } }),
    ).toEqual([]);
    expect(rulesFromConflict({ data: [{ id: 'a', name: 'A' }] })).toEqual([]);
    expect(rulesFromConflict({ errors: { body: 'conflict' } })).toEqual([]);
    expect(rulesFromConflict(undefined)).toEqual([]);
  });
});
