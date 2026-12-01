import { computed } from 'vue';
import { useDataApi } from '@/composables/axios';
import type { RuleSource } from '@/types/effectors';

// GET /api/rules/sources: the trigger catalogue, with each source's CEL declarations for
// completion. Field names are values, so they stay verbatim (`review_deadline`).
export function useRuleSources() {
  const { data, isLoading, error, execute } = useDataApi<RuleSource[]>(
    '/api/rules/sources',
    {},
    { immediate: true, initialData: [] },
  );

  const sources = computed<RuleSource[]>(() => data.value ?? []);

  function sourceByName(name?: string): RuleSource | undefined {
    return sources.value.find((s) => s.name === name);
  }

  return { sources, sourceByName, isLoading, error, reload: execute };
}
