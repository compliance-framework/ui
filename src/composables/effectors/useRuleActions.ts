import type { RuleAction, RuleActionInput } from '@/types/effectors';
import { useEffectorRequest } from './request';
import {
  RULE_ACTION_REQUEST_STOP_PATHS,
  RULE_ACTION_STOP_PATHS,
} from './stopPaths';

// Rule actions are resources of their own, with stable IDs: effects are keyed by
// (action ID, target), so each add, change or removal is its own request.
export function useRuleActions() {
  const createReq = useEffectorRequest<RuleAction>(
    'POST',
    RULE_ACTION_STOP_PATHS,
    RULE_ACTION_REQUEST_STOP_PATHS,
  );
  const updateReq = useEffectorRequest<RuleAction>(
    'PUT',
    RULE_ACTION_STOP_PATHS,
    RULE_ACTION_REQUEST_STOP_PATHS,
  );
  const deleteReq = useEffectorRequest<void>('DELETE');

  async function createAction(
    ruleId: string,
    input: RuleActionInput,
  ): Promise<RuleAction | undefined> {
    return createReq.run(`/api/rules/${ruleId}/actions`, {
      data: normalizeAction(input),
    });
  }

  async function updateAction(
    ruleId: string,
    actionId: string,
    input: RuleActionInput,
  ): Promise<RuleAction | undefined> {
    return updateReq.run(`/api/rules/${ruleId}/actions/${actionId}`, {
      data: normalizeAction(input),
    });
  }

  async function deleteAction(ruleId: string, actionId: string): Promise<void> {
    await deleteReq.run(`/api/rules/${ruleId}/actions/${actionId}`);
  }

  return { createAction, updateAction, deleteAction };
}

/**
 * The action as the API takes it: exactly one target field, empty durations, a zero
 * max-repeats and empty params left out.
 */
export function normalizeAction(input: RuleActionInput): RuleActionInput {
  const out: RuleActionInput = {
    effector: {
      agent: input.effector.agent.trim(),
      action: input.effector.action.trim(),
    },
    target: input.target.expr?.trim()
      ? { expr: input.target.expr }
      : { identity: (input.target.identity ?? '').trim() },
  };
  if (input.delay?.trim()) out.delay = input.delay.trim();
  if (input.repeat?.trim()) out.repeat = input.repeat.trim();
  if (input.maxRepeats) out.maxRepeats = input.maxRepeats;
  // Only the values the rule sets; none (or {}) leaves every parameter at its default.
  if (input.params && Object.keys(input.params).length) {
    out.params = input.params;
  }
  return out;
}
