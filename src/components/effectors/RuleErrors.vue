<template>
  <div data-test="rule-errors">
    <p
      v-if="!errors.length"
      class="text-sm text-gray-500 dark:text-slate-400"
      data-test="rule-errors-empty"
    >
      No expression has failed recently.
    </p>
    <div v-else class="overflow-x-auto">
      <table class="w-full min-w-[720px] text-sm">
        <thead class="bg-gray-50 dark:bg-slate-800">
          <tr>
            <th class="text-left p-2 font-semibold">Subject</th>
            <th class="text-left p-2 font-semibold">Expression</th>
            <th class="text-left p-2 font-semibold">Error</th>
            <th class="text-left p-2 font-semibold">Count</th>
            <th class="text-left p-2 font-semibold">Last seen</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(e, i) in errors"
            :key="`${e.ruleActionId ?? 'when'}-${e.subjectId}-${i}`"
            class="border-t border-ccf-300 dark:border-slate-700 align-top"
            data-test="rule-error-row"
          >
            <td class="p-2 font-mono text-xs" :title="e.subjectId">
              {{ shortId(e.subjectId) }}
            </td>
            <td class="p-2 text-xs">
              <span class="text-gray-600 dark:text-slate-400">{{
                whereOf(e)
              }}</span>
              <code class="block break-all text-gray-800 dark:text-slate-300">{{
                e.expression
              }}</code>
            </td>
            <td class="p-2 text-xs text-red-600 dark:text-red-400">
              {{ e.error }}
            </td>
            <td class="p-2">{{ e.count }}</td>
            <td class="p-2 text-xs text-gray-600 dark:text-slate-400">
              {{ formatAge(e.lastSeen) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
// Expressions that failed at evaluation time, kept per rule and per action: a failing `when`
// counts as no match, and a failing target expression produces no target for that subject.
import { formatAge, shortId } from './format';
import type { RuleAction, RuleError } from '@/types/effectors';

const props = withDefaults(
  defineProps<{ errors: RuleError[]; actions?: RuleAction[] }>(),
  { actions: () => [] },
);

function whereOf(e: RuleError): string {
  if (!e.ruleActionId) return 'when';
  const a = props.actions.find((x) => x.id === e.ruleActionId);
  return a
    ? `target of ${a.effector.agentName || a.effector.agent} / ${a.effector.action}`
    : 'target expression';
}
</script>
