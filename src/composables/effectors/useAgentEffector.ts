import { isAxiosError } from 'axios';
import type { AgentEffector, RuleRef } from '@/types/effectors';
import { useEffectorRequest } from './request';
import { statusOf } from './errors';

// An agent's effector side and the agent delete that also deletes its rules.
//
// Every call to the agent effector routes lives here, so their shapes are easy to adjust:
//   GET  /api/admin/agents/{id}/effector          → AgentEffector
//   PUT  /api/admin/agents/{id}/effector          {base-url}; resets to pending-verify
//   POST /api/admin/agents/{id}/effector/resync   → 202
//   DELETE /api/admin/agents/{id}                 → 409 {errors: {body, rules}} while rules use it
//   DELETE /api/admin/agents/{id}?confirm=delete-rules

export type AgentDeleteResult =
  { deleted: true } | { deleted: false; rules: RuleRef[] };

export function useAgentEffector() {
  const getReq = useEffectorRequest<AgentEffector>('GET');
  const putReq = useEffectorRequest<AgentEffector>('PUT');
  const resyncReq = useEffectorRequest<unknown>('POST');
  const deleteReq = useEffectorRequest<void>('DELETE');

  async function getAgentEffector(
    agentId: string,
  ): Promise<AgentEffector | undefined> {
    try {
      return await getReq.run(`/api/admin/agents/${agentId}/effector`);
    } catch (error) {
      // An agent that was never set up as an effector may have no effector row yet.
      if (statusOf(error) === 404) return undefined;
      throw error;
    }
  }

  async function setBaseUrl(
    agentId: string,
    baseUrl: string,
  ): Promise<AgentEffector | undefined> {
    return putReq.run(`/api/admin/agents/${agentId}/effector`, {
      data: { baseUrl },
    });
  }

  async function resync(agentId: string): Promise<void> {
    await resyncReq.run(`/api/admin/agents/${agentId}/effector/resync`, {
      data: {},
    });
  }

  /**
   * Deletes an agent. Without `confirmDeleteRules`, an agent used by rules answers 409 with
   * those rules, returned here so the caller can confirm and retry.
   */
  async function deleteAgent(
    agentId: string,
    confirmDeleteRules = false,
  ): Promise<AgentDeleteResult> {
    try {
      await deleteReq.run(`/api/admin/agents/${agentId}`, {
        params: confirmDeleteRules ? { confirm: 'delete-rules' } : undefined,
      });
      return { deleted: true };
    } catch (error) {
      if (statusOf(error) === 409 && isAxiosError(error)) {
        return {
          deleted: false,
          rules: rulesFromConflict(error.response?.data),
        };
      }
      throw error;
    }
  }

  return {
    getAgentEffector,
    setBaseUrl,
    resync,
    deleteAgent,
    isLoading: getReq.isLoading,
    isSaving: putReq.isLoading,
    isResyncing: resyncReq.isLoading,
  };
}

/**
 * The rules listed in a 409 body. Error bodies are not camelCased; the shape isn't pinned
 * yet, so accept `{rules}`, `{data: {rules}}`, `{data: [...]}` and `{errors: {rules}}`.
 */
export function rulesFromConflict(body: unknown): RuleRef[] {
  const b = (body ?? {}) as Record<string, unknown>;
  const data = b.data as Record<string, unknown> | unknown[] | undefined;
  const errors = b.errors as Record<string, unknown> | undefined;
  const list =
    (Array.isArray(b.rules) && b.rules) ||
    (Array.isArray(data) && data) ||
    (data && !Array.isArray(data) && Array.isArray(data.rules) && data.rules) ||
    (errors && Array.isArray(errors.rules) && errors.rules) ||
    [];
  return (list as Record<string, unknown>[])
    .filter((r) => r && typeof r === 'object')
    .map((r) => {
      const id = String(r.id ?? r['rule-id'] ?? '');
      return { id, name: String(r.name ?? r['rule-name'] ?? id) };
    });
}
