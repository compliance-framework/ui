import { describe, expect, it } from 'vitest';
import {
  acceptedSchemes,
  actionInputFrom,
  checkIdentity,
  patternMatches,
  splitIdentity,
  draftFromAction,
  emptyActionDraft,
  emptyRuleForm,
  isDuration,
  ruleInputFrom,
  constantIdentities,
  placeholderIdentity,
} from '../drafts';
import { validateActionDraft } from '../validate';
import { notifyChannel, notifyOwner, slackAction } from './fixtures';
import type { RuleAction } from '@/types/effectors';

describe('drafts', () => {
  it('accepts Go durations and days', () => {
    for (const ok of ['', '15m', '24h', '168h', '7d', '1d12h', '1.5h']) {
      expect(isDuration(ok)).toBe(true);
    }
    for (const bad of ['7', 'd', '1w', '-5m', 'h1']) {
      expect(isDuration(bad)).toBe(false);
    }
  });

  it('round-trips an action and builds the rule input', () => {
    const action: RuleAction = {
      id: 'a1',
      effector: { agent: 'ag', agentName: 'notify', action: 'notify' },
      target: { expr: '"slack-user:" + subject.id' },
      repeat: '24h',
      maxRepeats: 3,
      params: { show_labels: false, on: { repeated: { text: 'x' } } },
      status: 'ok',
      createdAt: '',
      updatedAt: '',
    };
    const draft = draftFromAction(action);
    expect(draft.targetMode).toBe('expr');
    expect(actionInputFrom(draft)).toEqual({
      effector: { agent: 'ag', action: 'notify' },
      target: { expr: '"slack-user:" + subject.id' },
      delay: '',
      repeat: '24h',
      maxRepeats: 3,
      params: { show_labels: false, on: { repeated: { text: 'x' } } },
    });
    expect(draftFromAction({ ...action, params: undefined }).params).toEqual(
      {},
    );
    const form = { ...emptyRuleForm(), name: ' R ', when: 'true', for: '7d' };
    expect(ruleInputFrom(form, [draft])).toMatchObject({
      name: 'R',
      trigger: { source: 'evidence', when: 'true', for: '7d' },
      actions: [{ effector: { agent: 'ag' } }],
    });
  });

  it('checks identities against the scheme and its value-pattern', () => {
    expect(checkIdentity('', slackAction)).toMatch(/Enter/);
    expect(checkIdentity('platform', slackAction)).toMatch(/scheme:value/);
    expect(checkIdentity('Bad:x', slackAction)).toMatch(/not a valid scheme/);
    expect(checkIdentity('github-repo:x', slackAction)).toMatch(
      /doesn't accept the github-repo scheme \(accepts slack-channel\)/,
    );
    // The scheme's description and example, not its regex.
    expect(checkIdentity('slack-channel:platform', slackAction)).toBe(
      'Enter a slack-channel value (channel name with #), e.g. #platform.',
    );
    expect(
      checkIdentity('slack-channel:#platform-alerts', slackAction),
    ).toBeUndefined();
    // The action's include patterns (slack-channel:#platform-*) apply too.
    expect(checkIdentity('slack-channel:#general', slackAction)).toMatch(
      /only targets slack-channel:#platform-\*/,
    );
    expect(
      checkIdentity('slack-channel:#platform-secret', {
        ...slackAction,
        targets: {
          include: ['slack-channel:#platform-*'],
          exclude: ['slack-channel:#platform-secret'],
        },
      }),
    ).toMatch(/excludes slack-channel:#platform-secret/);
    // Without an action, only the syntax is checked.
    expect(checkIdentity('anything:goes')).toBeUndefined();
  });

  it('narrows schemes to the accepted ones and checks against them', () => {
    const action = {
      ...slackAction,
      targetSchemes: [
        ...slackAction.targetSchemes,
        { name: 'slack-user', valuePattern: 'U[A-Z0-9]+' },
      ],
      acceptedSchemes: slackAction.targetSchemes,
    };
    expect(acceptedSchemes(action).map((s) => s.name)).toEqual([
      'slack-channel',
    ]);
    // Declared by the plugin but not accepted by this action.
    expect(checkIdentity('slack-user:U123', action)).toMatch(
      /doesn't accept the slack-user scheme \(accepts slack-channel\)/,
    );
    // Older APIs without accepted-schemes: every declared scheme.
    expect(acceptedSchemes(slackAction)).toBe(slackAction.targetSchemes);
    expect(acceptedSchemes(undefined)).toEqual([]);
  });

  it('splits identities and matches target globs like the API', () => {
    expect(splitIdentity('slack-channel:#a:b')).toEqual({
      scheme: 'slack-channel',
      value: '#a:b',
    });
    expect(splitIdentity('plain')).toEqual({ scheme: '', value: 'plain' });
    expect(patternMatches('slack-handle:*', 'slack-handle:alice')).toBe(true);
    expect(patternMatches('slack-handle:*', 'slack-user:alice')).toBe(false);
    expect(
      patternMatches(
        'github-repo:github.com/acme/*',
        'github-repo:github.com/acme/x/y',
      ),
    ).toBe(false);
    expect(
      patternMatches(
        'github-repo:github.com/**',
        'github-repo:github.com/acme/x',
      ),
    ).toBe(true);
    expect(patternMatches('x:a?c', 'x:abc')).toBe(true);
    expect(patternMatches('x:a.c', 'x:abc')).toBe(false);
    expect(patternMatches('x:a\\*', 'x:a*')).toBe(true);
    expect(patternMatches('x:a\\*', 'x:ab')).toBe(false);
  });

  it('validates timing fields', () => {
    const errors = validateActionDraft(
      {
        ...draftFromAction({
          id: 'a',
          effector: { agent: 'ag', action: 'notify' },
          target: { identity: 'slack-channel:#platform-a' },
          status: 'ok',
          createdAt: '',
          updatedAt: '',
        }),
        delay: '1w',
        maxRepeats: 2,
      },
      slackAction,
    );
    expect(Object.keys(errors).sort()).toEqual(['delay', 'max-repeats']);
    expect(errors['max-repeats']).toBe('Set Repeat to use Max repeats.');
  });

  it('checks params against the registered action only', () => {
    const draft = {
      ...emptyActionDraft(),
      agent: 'agent-notify',
      action: 'notify-channel',
      identity: 'slack-channel:#ccf-alerts',
      params: { layout: 'detailed', on: { activated: { style: 'loud' } } },
    };
    expect(validateActionDraft(draft, notifyChannel)).toEqual({
      'params.layout': 'Locked by the operator.',
      'params.on.activated.style':
        'Must be one of neutral, good, bad, warning.',
    });
    // Not registered: the API checks the params on save.
    expect(validateActionDraft(draft)).toEqual({});
  });

  it('reads constant target expressions', () => {
    expect(constantIdentities('"slack-channel:#a"')).toEqual([
      'slack-channel:#a',
    ]);
    expect(constantIdentities(" 'slack-handle:bob' ")).toEqual([
      'slack-handle:bob',
    ]);
    expect(constantIdentities('["a:b", \'c:d\',]')).toEqual(['a:b', 'c:d']);
    expect(constantIdentities('"a:\\"q\\""')).toEqual(['a:"q"']);
    for (const expr of [
      '',
      '[]',
      '"a" + "b"',
      '"slack-channel:#" + subject.labels["team"]',
      '["a", subject.id]',
      '"""a"""',
      '"unterminated',
      '["a"] + ["b"]',
    ]) {
      expect(constantIdentities(expr)).toBeUndefined();
    }
  });

  it('makes placeholders the action accepts', () => {
    // The scheme's example passes the include pattern: use it.
    expect(placeholderIdentity(notifyOwner, 'slack-handle')).toBe(
      'slack-handle:alice',
    );
    // It doesn't (#ccf-* only): one made from the pattern.
    expect(placeholderIdentity(notifyChannel, 'slack-channel')).toBe(
      'slack-channel:#ccf-alerts',
    );
    expect(placeholderIdentity(undefined, 'slack-channel')).toBeUndefined();
  });

  it("leads a value error with the scheme's description and example", () => {
    expect(checkIdentity('slack-handle:Alice!', notifyOwner)).toBe(
      'Enter a Slack username, e.g. alice.',
    );
  });
});
