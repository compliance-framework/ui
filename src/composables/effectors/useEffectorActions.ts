import type { EffectorAction, EffectorActionFilter } from '@/types/effectors';
import { useEffectorRequest } from './request';
import { EFFECTOR_ACTION_STOP_PATHS } from './stopPaths';

// GET /api/effector-actions: the effector actions agents registered, one per (agent,
// action). Read-only: they come from the agent's configuration.
export function useEffectorActions() {
  const req = useEffectorRequest<EffectorAction[]>(
    'GET',
    EFFECTOR_ACTION_STOP_PATHS,
  );

  async function listEffectorActions(
    filter: EffectorActionFilter = {},
  ): Promise<EffectorAction[]> {
    return (
      (await req.run('/api/effector-actions', {
        params: {
          agent: filter.agent,
          kind: filter.kind,
          effect: filter.effect,
          'target-scheme': filter.targetScheme,
        },
      })) ?? []
    );
  }

  return { listEffectorActions, isLoading: req.isLoading };
}

/** Effector actions grouped by agent (name, then ID), for pickers. */
export function groupByAgent(
  actions: EffectorAction[],
): { agent: string; agentName: string; actions: EffectorAction[] }[] {
  const groups = new Map<
    string,
    { agent: string; agentName: string; actions: EffectorAction[] }
  >();
  for (const a of actions) {
    let g = groups.get(a.agent);
    if (!g) {
      g = { agent: a.agent, agentName: a.agentName || a.agent, actions: [] };
      groups.set(a.agent, g);
    }
    g.actions.push(a);
  }
  return [...groups.values()]
    .map((g) => ({
      ...g,
      actions: [...g.actions].sort((x, y) => x.name.localeCompare(y.name)),
    }))
    .sort(
      (x, y) =>
        x.agentName.localeCompare(y.agentName) ||
        x.agent.localeCompare(y.agent),
    );
}
