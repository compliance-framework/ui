import type {
  Effect,
  EffectDelivery,
  EffectHistoryEntry,
} from '@/types/effectors';
import { useEffectorRequest } from './request';
import { EFFECT_LIST_STOP_PATHS, EFFECT_STOP_PATHS } from './stopPaths';

// Effects of a rule, one effect with its document, its history and deliveries (24h), and
// redelivery (rule:update). An effect carries `deliveryFailed` when a generation's delivery
// failed for good; the agent gets that generation when it next starts, or on a redeliver.
export function useEffects() {
  const listReq = useEffectorRequest<Effect[]>('GET', EFFECT_LIST_STOP_PATHS);
  const getReq = useEffectorRequest<Effect>('GET', EFFECT_STOP_PATHS);
  const historyReq = useEffectorRequest<EffectHistoryEntry[]>('GET');
  const deliveriesReq = useEffectorRequest<EffectDelivery[]>('GET');
  const redeliverReq = useEffectorRequest<Effect>('POST', EFFECT_STOP_PATHS);

  /** Every effect of the rule, in a state if given (all pages of the paginated route). */
  async function listRuleEffects(
    ruleId: string,
    state?: string,
  ): Promise<Effect[]> {
    return listReq.runAllPages(`/api/rules/${ruleId}/effects`, {
      params: { state },
    });
  }

  async function getEffect(id: string): Promise<Effect | undefined> {
    return getReq.run(`/api/effects/${id}`);
  }

  async function getEffectHistory(id: string): Promise<EffectHistoryEntry[]> {
    return (await historyReq.run(`/api/effects/${id}/history`)) ?? [];
  }

  async function getEffectDeliveries(id: string): Promise<EffectDelivery[]> {
    return (await deliveriesReq.run(`/api/effects/${id}/deliveries`)) ?? [];
  }

  /**
   * Re-sends an effect. When its latest generation is undelivered (`deliveryFailed`), that
   * same generation is sent again unchanged, in any state: this is how a lost `cleared`
   * reaches the agent. Otherwise an active or finished effect gets a new generation with
   * transition `redelivered` and the same content; any other effect is a 409.
   */
  async function redeliverEffect(id: string): Promise<Effect | undefined> {
    return redeliverReq.run(`/api/effects/${id}/redeliver`, { data: {} });
  }

  return {
    listRuleEffects,
    getEffect,
    getEffectHistory,
    getEffectDeliveries,
    redeliverEffect,
    isLoadingEffects: listReq.isLoading,
    isRedelivering: redeliverReq.isLoading,
  };
}
