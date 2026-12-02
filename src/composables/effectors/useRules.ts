import type { Rule, RuleInput } from '@/types/effectors';
import { useEffectorRequest } from './request';
import { RULE_REQUEST_STOP_PATHS, RULE_STOP_PATHS } from './stopPaths';

export interface RuleListFilter {
  source?: string;
  enabled?: boolean;
}

// Rules: GET/POST /api/rules, GET/PUT/DELETE /api/rules/{id}, PUT /api/rules/{id}/enabled.
// PUT changes the rule's own fields only; actions have their own routes (useRuleActions).
export function useRules() {
  const listReq = useEffectorRequest<Rule[]>('GET', RULE_STOP_PATHS);
  const getReq = useEffectorRequest<Rule>('GET', RULE_STOP_PATHS);
  const createReq = useEffectorRequest<Rule>(
    'POST',
    RULE_STOP_PATHS,
    RULE_REQUEST_STOP_PATHS,
  );
  const updateReq = useEffectorRequest<Rule>('PUT', RULE_STOP_PATHS);
  const deleteReq = useEffectorRequest<void>('DELETE');
  const enabledReq = useEffectorRequest<Rule>('PUT', RULE_STOP_PATHS);

  /** Every rule matching the filter (the route is paginated: all pages are read). */
  async function listRules(filter: RuleListFilter = {}): Promise<Rule[]> {
    return listReq.runAllPages('/api/rules', {
      params: { source: filter.source, enabled: filter.enabled },
    });
  }

  async function getRule(id: string): Promise<Rule | undefined> {
    return getReq.run(`/api/rules/${id}`);
  }

  async function createRule(input: RuleInput): Promise<Rule | undefined> {
    return createReq.run('/api/rules', { data: input });
  }

  async function updateRule(
    id: string,
    input: RuleInput,
  ): Promise<Rule | undefined> {
    // Actions are ignored by PUT; don't send them.
    const { actions: _actions, ...rest } = input;
    void _actions;
    return updateReq.run(`/api/rules/${id}`, { data: rest });
  }

  async function deleteRule(id: string): Promise<void> {
    await deleteReq.run(`/api/rules/${id}`);
  }

  /** Disabling clears the rule's effects. */
  async function setRuleEnabled(
    id: string,
    enabled: boolean,
  ): Promise<Rule | undefined> {
    return enabledReq.run(`/api/rules/${id}/enabled`, { data: { enabled } });
  }

  return {
    listRules,
    getRule,
    createRule,
    updateRule,
    deleteRule,
    setRuleEnabled,
    isLoadingList: listReq.isLoading,
    isLoadingRule: getReq.isLoading,
    isSaving: createReq.isLoading,
  };
}
