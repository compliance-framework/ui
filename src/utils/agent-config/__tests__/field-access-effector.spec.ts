// Effector field access (effector_classify.go, remoteconfig.go MatchOverridableActionConfigFlag):
// widening pointers are forbidden in every mode, unsafe fields need apply_all, action config
// keys follow overridable_action_config_flags.
import { describe, expect, it } from 'vitest';
import type {
  AgentConfigMode,
  AgentInstanceSummary,
  ConfigDoc,
  RemoteConfigDoc,
} from '@/types/agent-config';
import {
  EFFECTOR_LOCKED_TOOLTIP,
  FORBIDDEN_TOOLTIP,
  fieldAccess,
  forbiddenTooltip,
  isEffectorLockedPointer,
} from '../field-access';
import { actionConfigKeyOverridable, splitActionConfigFlag } from '../glob';

function inst(
  id: string,
  mode: AgentConfigMode,
  rc: RemoteConfigDoc = {},
): AgentInstanceSummary {
  return {
    instanceId: id,
    hostname: id,
    agentVersion: null,
    mode,
    firstSeenAt: '',
    lastSeenAt: '',
    reportedAt: '2026-10-01T00:00:00Z',
    stale: false,
    appliedRevision: 1,
    attemptedRevision: 1,
    status: 'applied',
    reason: null,
    error: null,
    syncStatus: 'in-sync',
    effectiveDigest: null,
    heartbeatConfigRevision: 1,
    reportStale: false,
    unsafe: [],
    remoteConfig: { mode, ...rc },
  };
}

const safe = (rc: RemoteConfigDoc = {}) => inst('safe', 'apply_safe', rc);
const all = () => inst('all', 'apply_all');
const report = () => inst('rep', 'report');

const A = '/plugins/slack/actions/notify';
const state = (ptr: string, instances: AgentInstanceSummary[]) =>
  fieldAccess(ptr, instances).state;

describe('effector field access', () => {
  it('locks a plugin type and an action effect in every mode', () => {
    for (const ptr of ['/plugins/slack/type', `${A}/effect`]) {
      expect(isEffectorLockedPointer(ptr)).toBe(true);
      expect(state(ptr, [all()])).toBe('forbidden');
      expect(state(ptr, [])).toBe('forbidden');
      expect(forbiddenTooltip(ptr)).toBe(EFFECTOR_LOCKED_TOOLTIP);
    }
    expect(isEffectorLockedPointer(`${A}/effects`)).toBe(false);
    expect(isEffectorLockedPointer('/plugins/slack/config/type')).toBe(false);
    expect(forbiddenTooltip('/api/url')).toBe(FORBIDDEN_TOOLTIP);
  });

  it('safe edits apply on apply_safe and apply_all, never in report mode', () => {
    const ptrs = [
      A,
      '/plugins/slack/actions',
      `${A}/description`,
      `${A}/targets/include`,
      `${A}/targets/exclude`,
      `${A}/rule_kinds`,
      `${A}/publish_targets`,
      `${A}/targets_refresh`,
      '/plugins/slack/reconcile_interval',
      '/plugins/slack/targets_refresh',
      '/plugins/slack/apply_timeout',
      '/plugins/slack/reconcile_timeout',
      '/plugins/slack/max_concurrency',
    ];
    for (const ptr of ptrs) {
      expect([ptr, state(ptr, [safe()])]).toEqual([ptr, 'editable']);
      expect([ptr, state(ptr, [all()])]).toEqual([ptr, 'editable']);
      expect([ptr, state(ptr, [report()])]).toEqual([ptr, 'readonly']);
    }
  });

  it('unsafe fields are restricted on apply_safe hosts and editable on apply_all', () => {
    const ptrs = [
      `${A}/on_clear`,
      `${A}/on_stale`,
      '/plugins/slack/on_stale',
      `${A}/params/defaults`,
      `${A}/params/defaults/text`,
    ];
    for (const ptr of ptrs) {
      expect([ptr, state(ptr, [safe()])]).toEqual([ptr, 'readonly']);
      expect([ptr, state(ptr, [all()])]).toEqual([ptr, 'editable']);
      const mixed = fieldAccess(ptr, [safe(), all()]);
      expect([ptr, mixed.state]).toEqual([ptr, 'restricted']);
      expect(mixed.restrictions[0].reason).toContain('apply_all');
    }
  });

  it('params.locked: adding applies on apply_safe, removing needs apply_all', () => {
    const a = fieldAccess(`${A}/params/locked`, [safe()]);
    expect(a.state).toBe('restricted');
    expect(a.restrictions[0].partial).toBe(true);
    expect(state(`${A}/params/locked`, [all()])).toBe('editable');
  });

  describe('action config keys (overridable_action_config_flags)', () => {
    const key = (flags: string[], k = 'channel') =>
      state(`${A}/config/${k}`, [
        safe({ overridable_action_config_flags: flags }),
      ]);

    it('matches each segment with its own glob', () => {
      expect(key(['slack:notify:channel'])).toBe('editable');
      expect(key(['slack:*:channel'])).toBe('editable');
      expect(key(['s*:n?tify:ch*'])).toBe('editable');
      expect(key(['slack:page:channel'])).toBe('readonly');
      expect(key(['other:notify:channel'])).toBe('readonly');
      // Case-sensitive.
      expect(key(['Slack:notify:channel'])).toBe('readonly');
    });

    it('needs exactly three non-empty segments: a bare "*" never matches', () => {
      expect(key(['*'])).toBe('readonly');
      expect(key(['*:*'])).toBe('readonly');
      expect(key(['slack:notify:'])).toBe('readonly');
      expect(key([':notify:channel'])).toBe('readonly');
      expect(key(['*:*:*'])).toBe('editable');
    });

    it('splits at the first two colons, so a key may hold one', () => {
      expect(key(['slack:notify:a:b'], 'a:b')).toBe('editable');
      expect(key(['slack:notify:a:*'], 'a:b')).toBe('editable');
      expect(splitActionConfigFlag('p:a:k:x')).toEqual(['p', 'a', 'k:x']);
      expect(splitActionConfigFlag('p:a')).toBeNull();
    });

    it('ignores overridable_config_flags (a separate list)', () => {
      const i = safe({ overridable_config_flags: ['*', 'slack:*'] });
      expect(state(`${A}/config/channel`, [i])).toBe('readonly');
    });

    it('a malformed glob never matches; apply_all applies every key', () => {
      expect(actionConfigKeyOverridable(['slack:[:x'], 'slack', 'a', 'x')).toBe(
        false,
      );
      expect(state(`${A}/config/anything`, [all()])).toBe('editable');
    });

    it('the whole config map needs an entry for that plugin and action', () => {
      const map = (flags: string[]) =>
        state(`${A}/config`, [
          safe({ overridable_action_config_flags: flags }),
        ]);
      expect(map(['slack:notify:x'])).toBe('editable');
      expect(map(['slack:page:x'])).toBe('readonly');
      expect(map(['*'])).toBe('readonly');
    });
  });

  it('re-enabling an effector plugin the file disables is refused in every mode', () => {
    const file = (type?: 'effector'): ConfigDoc => ({
      plugins: { slack: { source: 'x', enabled: false, type } },
    });
    const ctx = (base: ConfigDoc, i: AgentInstanceSummary) => ({
      instances: [i],
      bases: new Map([[i.instanceId, base]]),
    });
    const eff = fieldAccess(
      '/plugins/slack/enabled',
      ctx(file('effector'), all()),
    );
    expect(eff.state).toBe('readonly');
    expect(eff.restrictions[0].reason).toContain('effector');
    expect(
      fieldAccess('/plugins/slack/enabled', ctx(file(), all())).state,
    ).toBe('editable');
  });
});
