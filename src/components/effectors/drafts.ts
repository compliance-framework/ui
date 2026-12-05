// Form models for the rule editor and the pure conversions to and from the API shapes.
import type {
  Rule,
  RuleAction,
  RuleActionInput,
  RuleActionParams,
  RuleActionStatus,
  RuleInput,
} from '@/types/effectors';

export interface RuleFormModel {
  name: string;
  description: string;
  enabled: boolean;
  source: string;
  when: string;
  for: string;
}

export type TargetMode = 'identity' | 'expr';

/** A rule action being written; `id` is set once the API has it. */
export interface RuleActionDraft {
  id?: string;
  agent: string;
  agentName?: string;
  action: string;
  targetMode: TargetMode;
  identity: string;
  expr: string;
  delay: string;
  repeat: string;
  maxRepeats: number | null;
  /** Only the parameter values the rule sets (keys verbatim). */
  params: RuleActionParams;
  status?: RuleActionStatus;
}

export function emptyRuleForm(source = 'evidence'): RuleFormModel {
  return {
    name: '',
    description: '',
    enabled: true,
    source,
    when: '',
    for: '',
  };
}

export function ruleFormFrom(rule: Rule): RuleFormModel {
  return {
    name: rule.name,
    description: rule.description ?? '',
    enabled: rule.enabled,
    source: rule.trigger.source,
    when: rule.trigger.when ?? '',
    for: rule.trigger.for ?? '',
  };
}

export function draftFromAction(action: RuleAction): RuleActionDraft {
  const expr = action.target.expr ?? '';
  return {
    id: action.id,
    agent: action.effector.agent,
    agentName: action.effector.agentName,
    action: action.effector.action,
    targetMode: expr ? 'expr' : 'identity',
    identity: action.target.identity ?? '',
    expr,
    delay: action.delay ?? '',
    repeat: action.repeat ?? '',
    maxRepeats: action.maxRepeats ?? null,
    params: action.params ?? {},
    status: action.status,
  };
}

export function actionInputFrom(draft: RuleActionDraft): RuleActionInput {
  return {
    effector: { agent: draft.agent, action: draft.action },
    target:
      draft.targetMode === 'expr'
        ? { expr: draft.expr }
        : { identity: draft.identity },
    delay: draft.delay,
    repeat: draft.repeat,
    maxRepeats: draft.maxRepeats ?? undefined,
    params: draft.params,
  };
}

export function ruleInputFrom(
  form: RuleFormModel,
  actions: RuleActionDraft[] = [],
): RuleInput {
  return {
    name: form.name.trim(),
    description: form.description,
    enabled: form.enabled,
    trigger: {
      source: form.source,
      when: form.when,
      ...(form.for.trim() ? { for: form.for.trim() } : {}),
    },
    actions: actions.map(actionInputFrom),
  };
}

const DURATION = /^(?:\d+d)?(?:\d+(?:\.\d+)?(?:ns|us|µs|ms|s|m|h))*$/;

/** Go-style durations plus days (`15m`, `24h`, `7d`, `1d12h`); empty is allowed. */
export function isDuration(value: string): boolean {
  const v = value.trim();
  return v === '' || (DURATION.test(v) && /\d/.test(v));
}

/** A short description of an action's target: the identity or the expression. */
export function targetSummary(draft: {
  targetMode: TargetMode;
  identity: string;
  expr: string;
}): string {
  return draft.targetMode === 'expr' ? draft.expr : draft.identity;
}
