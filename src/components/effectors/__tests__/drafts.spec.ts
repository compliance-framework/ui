import { describe, expect, it } from 'vitest';
import {
  actionInputFrom,
  draftFromAction,
  emptyRuleForm,
  isDuration,
  ruleInputFrom,
} from '../drafts';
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
});
