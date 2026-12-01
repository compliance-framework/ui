// Form models for the rule editor and the pure conversions to and from the API shapes.
import type {
  RuleAction,
  RuleActionParams,
  RuleActionStatus,
} from '@/types/effectors';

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

/** A short description of an action's target: the identity or the expression. */
export function targetSummary(draft: {
  targetMode: TargetMode;
  identity: string;
  expr: string;
}): string {
  return draft.targetMode === 'expr' ? draft.expr : draft.identity;
}
