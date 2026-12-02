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

  /**
   * The agent's effector side, or `null` when the agent doesn't exist (the API's only 404
   * here). An agent never set up as an effector is not a 404: it answers `status: not-set`.
   */
  async function getAgentEffector(
    agentId: string,
  ): Promise<AgentEffector | null | undefined> {
    try {
      return await getReq.run(`/api/admin/agents/${agentId}/effector`);
    } catch (error) {
      if (statusOf(error) === 404) return null;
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
 * The rules listed in the 409 body: `api.Error` with the rules next to the message,
 * `{"errors": {"body": "<message>", "rules": [{"id", "name"}]}}` (error bodies are not
 * camelCased). Any other body lists no rules.
 */
export function rulesFromConflict(body: unknown): RuleRef[] {
  const errors = (body as { errors?: { rules?: unknown } } | null | undefined)
    ?.errors;
  if (!errors || !Array.isArray(errors.rules)) return [];
  return (errors.rules as unknown[])
    .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
    .map((r) => {
      const id = String(r.id ?? '');
      return { id, name: typeof r.name === 'string' && r.name ? r.name : id };
    });
}
