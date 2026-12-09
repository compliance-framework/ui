import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { useRules } from '../useRules';
import { useRuleActions } from '../useRuleActions';
import { useRulePreview } from '../useRulePreview';
import { useRuleSources } from '../useRuleSources';
import {
  fieldErrorsOf,
  scopedFieldErrors,
  errorMessage,
  withoutActionErrors,
  actionIndexOf,
  withoutFieldErrors,
} from '../errors';
import { resetApiMock, respondWith, sent } from './apiMock';

vi.mock('@/composables/axios', () => import('./apiMock'));

const subjectDocument = {
  id: 's1',
  labels: { team_owner: 'payments', _agent: 'a1' },
  review_deadline: '2026-12-01T00:00:00Z',
};

beforeEach(() => resetApiMock());

describe('useRules', () => {
  it('sends kebab-case and reads camelCased rules', async () => {
    respondWith(() => ({
      status: 201,
      body: {
        data: {
          id: 'r1',
          name: 'n',
          trigger: { source: 'evidence', kind: 'state', when: 'true' },
          actions: [
            {
              id: 'a1',
              effector: { agent: 'ag', 'agent-name': 'platform', action: 'x' },
              target: { identity: 'slack-channel:#a' },
              'max-repeats': 3,
              status: 'ok',
            },
          ],
          'created-at': '2026-01-01T00:00:00Z',
        },
      },
    }));
    const { createRule } = useRules();
    const rule = await createRule({
      name: 'n',
      description: '',
      trigger: { source: 'evidence', when: 'true', for: '7d' },
      actions: [
        {
          effector: { agent: 'ag', action: 'x' },
          target: { identity: 'slack-channel:#a' },
          maxRepeats: 3,
          repeat: '24h',
        },
      ],
    });
    expect(sent[0].method).toBe('POST');
    expect(sent[0].url).toBe('/api/rules');
    expect(sent[0].body).toMatchObject({
      trigger: { for: '7d' },
      actions: [{ 'max-repeats': 3, repeat: '24h' }],
    });
    expect(rule?.actions[0].effector.agentName).toBe('platform');
    expect(rule?.actions[0].maxRepeats).toBe(3);
    expect(rule?.createdAt).toBe('2026-01-01T00:00:00Z');
  });

  it('PUT sends the rule fields only and toggles enabled', async () => {
    respondWith(() => ({ body: { data: { id: 'r1' } } }));
    const { updateRule, setRuleEnabled, listRules } = useRules();
    await updateRule('r1', {
      name: 'n',
      description: 'd',
      trigger: { source: 'evidence', when: 'true' },
      actions: [
        { effector: { agent: 'a', action: 'b' }, target: { identity: 'x:y' } },
      ],
    });
    expect(sent[0].url).toBe('/api/rules/r1');
    expect(sent[0].body).not.toHaveProperty('actions');
    await setRuleEnabled('r1', false);
    expect(sent[1]).toMatchObject({
      method: 'PUT',
      url: '/api/rules/r1/enabled',
      body: { enabled: false },
    });
    respondWith(() => ({ body: { data: [] } }));
    await listRules({ enabled: true });
    expect(sent[2].params).toEqual({ enabled: true, page: 1, limit: 100 });
  });

  it('lists every page of rules', async () => {
    respondWith((req) => {
      const page = Number(req.params?.page);
      return {
        body: {
          data: [{ id: `r${page}a` }, { id: `r${page}b` }],
          total: 4,
          page,
          limit: 100,
          totalPages: 2,
        },
      };
    });
    const { listRules } = useRules();
    const list = await listRules({ source: 'evidence' });
    expect(list.map((r) => r.id)).toEqual(['r1a', 'r1b', 'r2a', 'r2b']);
    expect(sent.map((r) => r.params)).toEqual([
      { source: 'evidence', page: 1, limit: 100 },
      { source: 'evidence', page: 2, limit: 100 },
    ]);
  });
});

describe('action params keep their keys', () => {
  // Parameter objects are plugin data: `show_labels` must reach the API as `show_labels`
  // (not `show-labels`) and come back as `show_labels` (not `showLabels`).
  const params = {
    show_labels: false,
    on: { repeated: { text: 'Still {{.Rule}}' } },
    mentions: ['here'],
  };

  it('on rule create, rule reads and the preview', async () => {
    respondWith(() => ({
      status: 201,
      body: {
        data: {
          id: 'r1',
          actions: [{ id: 'a1', 'max-repeats': 2, params }],
          'created-at': '',
        },
      },
    }));
    const { createRule, getRule, listRules } = useRules();
    const rule = await createRule({
      name: 'n',
      description: '',
      trigger: { source: 'evidence', when: 'true' },
      actions: [
        {
          effector: { agent: 'ag', action: 'x' },
          target: { identity: 'slack-channel:#a' },
          maxRepeats: 2,
          params,
        },
      ],
    });
    expect(sent[0].body).toMatchObject({
      actions: [{ 'max-repeats': 2, params }],
    });
    expect(rule?.actions[0].maxRepeats).toBe(2);
    expect(rule?.actions[0].params).toEqual(params);

    await getRule('r1');
    respondWith(() => ({
      body: { data: [{ id: 'r1', actions: [{ params }] }] },
    }));
    const list = await listRules();
    expect(list[0].actions[0].params).toEqual(params);

    respondWith(() => ({ body: { data: { actions: [] } } }));
    const { runPreview } = useRulePreview();
    await runPreview({
      name: 'n',
      description: '',
      trigger: { source: 'evidence', when: 'true' },
      actions: [
        {
          effector: { agent: 'ag', action: 'x' },
          target: { identity: 'slack-channel:#a' },
          params,
        },
      ],
    });
    expect(sent.at(-1)?.body).toMatchObject({ actions: [{ params }] });
  });

  it('on action create and update; empty params are left out', async () => {
    respondWith(() => ({
      body: { data: { id: 'a1', 'updated-at': 't', params } },
    }));
    const { createAction, updateAction } = useRuleActions();
    const saved = await createAction('r1', {
      effector: { agent: 'ag', action: 'x' },
      target: { identity: 'slack-channel:#a' },
      maxRepeats: 1,
      repeat: '1h',
      params,
    });
    expect(sent[0].body).toEqual({
      effector: { agent: 'ag', action: 'x' },
      target: { identity: 'slack-channel:#a' },
      repeat: '1h',
      'max-repeats': 1,
      params,
    });
    expect(saved?.params).toEqual(params);
    expect(saved?.updatedAt).toBe('t');
    await updateAction('r1', 'a1', {
      effector: { agent: 'ag', action: 'x' },
      target: { identity: 'slack-channel:#a' },
      params: {},
    });
    expect(sent[1].body).not.toHaveProperty('params');
  });
});

describe('useRuleActions', () => {
  it('posts one action with exactly one target and kebab keys', async () => {
    respondWith(() => ({ status: 201, body: { data: { id: 'a1' } } }));
    const { createAction, updateAction, deleteAction } = useRuleActions();
    await createAction('r1', {
      effector: { agent: ' ag ', action: 'x' },
      target: { identity: 'ignored', expr: '"slack-user:" + subject.id' },
      delay: '',
      maxRepeats: 0,
    });
    expect(sent[0].url).toBe('/api/rules/r1/actions');
    expect(sent[0].body).toEqual({
      effector: { agent: 'ag', action: 'x' },
      target: { expr: '"slack-user:" + subject.id' },
    });
    await updateAction('r1', 'a1', {
      effector: { agent: 'ag', action: 'x' },
      target: { identity: 'slack-channel:#a' },
      repeat: '24h',
      maxRepeats: 2,
    });
    expect(sent[1]).toMatchObject({
      method: 'PUT',
      url: '/api/rules/r1/actions/a1',
      body: { repeat: '24h', 'max-repeats': 2 },
    });
    respondWith(() => ({ status: 204, body: undefined }));
    await deleteAction('r1', 'a1');
    expect(sent[2]).toMatchObject({
      method: 'DELETE',
      url: '/api/rules/r1/actions/a1',
    });
    expect(sent[2].body).toBeUndefined();
  });
});

describe('useRulePreview', () => {
  it('keeps subject documents and the effect document verbatim', async () => {
    respondWith(() => ({
      body: {
        data: {
          evaluated: 2,
          matched: 1,
          'duration-ms': 4,
          'when-cost': { min: 1, max: 2 },
          subjects: [{ id: 's1', title: 'S', document: subjectDocument }],
          actions: [
            {
              index: 0,
              'effector-status': 'ready',
              status: 'ok',
              'no-target': 0,
              targets: [
                {
                  identity: 'slack-channel:#a',
                  subjects: ['s1'],
                  allowed: true,
                  effect: {
                    'repeat-count': 0,
                    trigger: {
                      source: 'evidence',
                      subjects: [{ id: 's1', document: subjectDocument }],
                    },
                    applied: { refs: { message_ts: '1' } },
                  },
                },
              ],
            },
          ],
          errors: [],
          warnings: [],
        },
      },
    }));
    const { runPreview, preview } = useRulePreview();
    await runPreview({
      name: '',
      description: '',
      trigger: { source: 'evidence', when: 'true' },
    });
    expect(sent[0].stopPaths).toContain('data.subjects.document');
    const p = preview.value!;
    expect(p.durationMs).toBe(4);
    expect(p.subjects[0].document).toEqual(subjectDocument);
    expect(p.actions[0].effectorStatus).toBe('ready');
    const effect = p.actions[0].targets[0].effect!;
    expect(effect['repeat-count']).toBe(0);
    expect(effect.trigger.subjects[0].document).toEqual(subjectDocument);
    expect(effect.applied?.refs).toEqual({ message_ts: '1' });
  });

  it('maps a 422 to field errors', async () => {
    respondWith(() => ({
      status: 422,
      body: {
        errors: {
          'trigger.when': 'line 1, col 9: undefined field staus',
          'actions[0].target.identity': 'bad',
        },
      },
    }));
    const { runPreview, preview, fieldErrors } = useRulePreview();
    await runPreview({
      name: '',
      description: '',
      trigger: { source: 'evidence', when: 'subject.staus' },
    });
    expect(preview.value).toBeUndefined();
    expect(fieldErrors.value['trigger.when']).toContain('staus');
    expect(scopedFieldErrors(fieldErrors.value, 'actions[0].')).toEqual({
      'target.identity': 'bad',
    });
  });
});

describe('useRuleSources', () => {
  it('keeps snake_case field names (values, not keys)', async () => {
    respondWith(() => ({
      body: {
        data: [
          {
            name: 'evidence',
            'authz-resource': 'evidence',
            subject: 'Subject',
            variables: [{ name: 'subject', type: 'Subject' }],
            types: [
              {
                name: 'Subject',
                fields: [{ name: 'review_deadline', type: 'timestamp' }],
              },
            ],
          },
        ],
      },
    }));
    const { sources, sourceByName } = useRuleSources();
    await nextTick();
    expect(sources.value[0].authzResource).toBe('evidence');
    expect(sourceByName('evidence')?.types[0].fields[0].name).toBe(
      'review_deadline',
    );
  });
});

describe('errors', () => {
  it('reads field errors only from a 422 and messages from body', async () => {
    respondWith(() => ({ status: 403, body: { errors: { body: 'no read' } } }));
    const { getRule } = useRules();
    const err = await getRule('x').catch((e: unknown) => e);
    expect(fieldErrorsOf(err)).toBeUndefined();
    expect(errorMessage(err, 'fallback')).toBe('no read');
  });

  it('reads field errors from a 409 that names fields (a duplicate name)', async () => {
    respondWith(() => ({
      status: 409,
      body: { errors: { name: 'an effect with this name exists' } },
    }));
    const { getRule } = useRules();
    const named = await getRule('x').catch((e: unknown) => e);
    expect(fieldErrorsOf(named)).toEqual({
      name: 'an effect with this name exists',
    });
    respondWith(() => ({
      status: 409,
      body: { errors: { body: 'conflict' } },
    }));
    const bodyOnly = await getRule('x').catch((e: unknown) => e);
    expect(fieldErrorsOf(bodyOnly)).toBeUndefined();
    expect(errorMessage(bodyOnly, 'fallback')).toBe('conflict');
  });

  it('drops field errors by key, keeping the object when nothing changes', () => {
    const errors = { name: 'x', 'trigger.when': 'y' };
    expect(withoutFieldErrors(errors, ['name'])).toEqual({
      'trigger.when': 'y',
    });
    expect(withoutFieldErrors(errors, ['trigger.for'])).toBe(errors);
  });

  it("drops a removed action's errors and moves the later actions' up a row", () => {
    expect(
      withoutActionErrors(
        {
          name: 'x',
          actions: 'at least one',
          'actions[0].delay': 'a',
          'actions[1].target.identity': 'b',
          'actions[1]': 'c',
          'actions[2].params.channel': 'd',
          'actions[12].delay': 'e',
        },
        1,
      ),
    ).toEqual({
      name: 'x',
      actions: 'at least one',
      'actions[0].delay': 'a',
      'actions[1].params.channel': 'd',
      'actions[11].delay': 'e',
    });
  });

  it('reads the action index of an actions[i] key', () => {
    expect(actionIndexOf('actions[0]')).toBe(0);
    expect(actionIndexOf('actions[12].target.identity')).toBe(12);
    expect(actionIndexOf('actions[3][1]')).toBe(3);
    expect(actionIndexOf('actions')).toBeUndefined();
    expect(actionIndexOf('trigger.when')).toBeUndefined();
  });
});
