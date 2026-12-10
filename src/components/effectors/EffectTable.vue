<template>
  <div data-test="effect-table">
    <div class="flex flex-wrap items-center gap-2 mb-3">
      <label :for="filterId" class="text-sm text-gray-600 dark:text-slate-400"
        >State</label
      >
      <select
        :id="filterId"
        :value="state"
        class="px-3 py-1 rounded-md border border-ccf-300 dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-slate-300 text-sm"
        data-test="effect-state-filter"
        @change="
          emit('update:state', ($event.target as HTMLSelectElement).value)
        "
      >
        <option value="">All</option>
        <option v-for="s in STATES" :key="s" :value="s">{{ s }}</option>
      </select>
    </div>
    <p v-if="loading" class="text-sm text-gray-500 dark:text-slate-400">
      Loading instances...
    </p>
    <p v-else-if="error" class="text-sm text-red-500" data-test="effects-error">
      {{ error }}
    </p>
    <p
      v-else-if="!effects.length"
      class="text-sm text-gray-500 dark:text-slate-400"
      data-test="effects-empty"
    >
      No instances{{ state ? ` in state ${state}` : '' }}.
    </p>
    <div v-else class="overflow-x-auto">
      <table class="w-full min-w-[900px] text-sm">
        <thead class="bg-gray-50 dark:bg-slate-800">
          <tr>
            <th class="text-left p-2 font-semibold">Target</th>
            <th class="text-left p-2 font-semibold">Action</th>
            <th class="text-left p-2 font-semibold">State</th>
            <th class="text-left p-2 font-semibold">Applied</th>
            <th class="text-left p-2 font-semibold">Subjects</th>
            <th class="text-left p-2 font-semibold">Generation</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="e in effects"
            :key="e.id"
            class="border-t border-ccf-300 dark:border-slate-700"
            data-test="effect-row"
          >
            <td class="p-2">
              <RouterLink
                :to="{
                  name: 'admin-effect-instance',
                  params: { id: e.ruleId, effectId: e.id },
                }"
                class="font-mono text-xs text-blue-700 dark:text-blue-300 hover:underline break-all"
              >
                {{ e.target }}
              </RouterLink>
            </td>
            <td class="p-2 text-xs text-gray-600 dark:text-slate-400">
              {{ actionLabel(e) }}
            </td>
            <td class="p-2">
              <StatusTag :status="e.state" />
              <span
                v-if="e.activeSince && e.state === 'active'"
                class="ml-1 text-xs text-gray-500"
                >since {{ formatAge(e.activeSince) }}</span
              >
              <StatusTag
                v-if="settledButFailed(e)"
                status="failed"
                label="last report failed"
                class="ml-1"
                :title="failedReportNote(e)"
                data-test="effect-failed-report"
              />
            </td>
            <td class="p-2">
              <template v-if="e.applied">
                <StatusTag :status="e.applied.status" />
                <span class="ml-1 text-xs text-gray-500">{{
                  formatAge(e.applied.at)
                }}</span>
              </template>
              <span v-else class="text-xs text-gray-500">not reported</span>
              <StatusTag
                v-if="e.deliveryFailed"
                status="failed"
                label="delivery failed"
                class="ml-1"
                :title="`The agent didn't get generation ${e.deliveryFailed.generation}: ${e.deliveryFailed.reason}`"
                data-test="effect-delivery-failed"
              />
            </td>
            <td class="p-2">{{ e.subjects.length }}</td>
            <td
              class="p-2 text-xs"
              :class="
                isUpToDate(e)
                  ? 'text-gray-600 dark:text-slate-400'
                  : 'text-amber-700 dark:text-amber-400'
              "
              data-test="effect-generation"
            >
              {{ generationSummary(e) }}
            </td>
          </tr>
        </tbody>
      </table>
      <p class="mt-1 text-xs text-gray-500 dark:text-slate-400">
        Generation: the instance's current generation against the last one the
        effector reported.
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
// The effects of a rule: one per (rule action, target), with its state, what the effector
// last reported, and the desired vs applied generation.
import { useId } from 'vue';
import { RouterLink } from 'vue-router';
import StatusTag from './StatusTag.vue';
import {
  failedReportNote,
  formatAge,
  generationSummary,
  isUpToDate,
  settledButFailed,
} from './format';
import type { Effect, RuleAction } from '@/types/effectors';

const props = withDefaults(
  defineProps<{
    effects: Effect[];
    actions?: RuleAction[];
    state?: string;
    loading?: boolean;
    /** Why the effects couldn't be loaded. */
    error?: string;
  }>(),
  { actions: () => [], state: '', loading: false, error: undefined },
);

const emit = defineEmits<{ 'update:state': [state: string] }>();

// Effect states; `disabled` is a transition (a disabled rule's effects become inactive).
const STATES = ['pending', 'active', 'finished', 'inactive'];
const filterId = `effect-state-${useId()}`;

function actionLabel(e: Effect): string {
  const a = props.actions.find((x) => x.id === e.ruleActionId);
  const agent = a?.effector.agentName || a?.effector.agent || e.agent;
  return `${agent} / ${e.effectorAction}`;
}
</script>
