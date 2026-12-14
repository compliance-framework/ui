<template>
  <div
    class="rounded-md bg-white dark:bg-slate-900 border border-ccf-300 dark:border-slate-700 overflow-x-auto"
  >
    <p v-if="loading" class="p-6 text-gray-500 dark:text-slate-400">
      Loading effects...
    </p>
    <p v-else-if="error" class="p-6 text-red-500">Error loading effects.</p>
    <p
      v-else-if="!rules.length"
      class="p-6 text-gray-500 dark:text-slate-400"
      data-test="rules-empty"
    >
      No effects yet.
    </p>
    <table v-else class="w-full min-w-[900px] text-sm">
      <thead class="bg-gray-50 dark:bg-slate-800">
        <tr>
          <th class="text-left p-3 font-semibold">Name</th>
          <th class="text-left p-3 font-semibold">Source</th>
          <th class="text-left p-3 font-semibold">Actions</th>
          <th class="text-left p-3 font-semibold">Enabled</th>
          <th class="text-left p-3 font-semibold">Updated</th>
          <th class="text-left p-3 font-semibold"></th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="rule in rules"
          :key="rule.id"
          class="border-t border-ccf-300 dark:border-slate-700"
          data-test="rule-row"
        >
          <td class="p-3">
            <RouterLink
              :to="{ name: 'admin-effect-detail', params: { id: rule.id } }"
              class="font-medium text-gray-900 dark:text-slate-200 hover:underline"
            >
              {{ rule.name }}
            </RouterLink>
            <p
              v-if="rule.description"
              class="text-xs text-gray-500 dark:text-slate-400 line-clamp-1"
            >
              {{ rule.description }}
            </p>
          </td>
          <td class="p-3 text-gray-600 dark:text-slate-400">
            {{ rule.trigger.source }}
          </td>
          <td class="p-3 text-gray-600 dark:text-slate-400">
            {{ rule.actions.length }}
            <StatusTag
              v-if="degradedCount(rule)"
              status="degraded"
              :label="`${degradedCount(rule)} degraded`"
              class="ml-1"
            />
          </td>
          <td class="p-3">
            <label class="inline-flex items-center gap-2 dark:text-slate-300">
              <input
                type="checkbox"
                :checked="rule.enabled"
                :disabled="!canUpdate || busyId === rule.id"
                :aria-label="`Enable ${rule.name}`"
                data-test="rule-enabled"
                @change="onToggle(rule, $event)"
              />
              {{ rule.enabled ? 'On' : 'Off' }}
            </label>
          </td>
          <td class="p-3 text-gray-600 dark:text-slate-400">
            {{ formatDateTime(rule.updatedAt) }}
          </td>
          <td class="p-3">
            <div class="flex flex-wrap gap-2 justify-end">
              <RouterLinkButton
                v-if="canUpdate"
                :to="{ name: 'admin-effect-edit', params: { id: rule.id } }"
              >
                Edit
              </RouterLinkButton>
              <TertiaryButton
                v-if="canDelete"
                data-test="rule-delete"
                @click="emit('delete', rule)"
              >
                Delete
              </TertiaryButton>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import { RouterLink } from 'vue-router';
import RouterLinkButton from '@/components/RouterLinkButton.vue';
import TertiaryButton from '@/volt/TertiaryButton.vue';
import StatusTag from './StatusTag.vue';
import { formatDateTime } from './format';
import type { Rule } from '@/types/effectors';

withDefaults(
  defineProps<{
    rules: Rule[];
    loading?: boolean;
    error?: boolean;
    canUpdate?: boolean;
    canDelete?: boolean;
    /** A rule whose enabled toggle is in flight. */
    busyId?: string;
  }>(),
  {
    loading: false,
    error: false,
    canUpdate: false,
    canDelete: false,
    busyId: undefined,
  },
);

const emit = defineEmits<{
  toggle: [rule: Rule, enabled: boolean];
  delete: [rule: Rule];
}>();

/**
 * A controlled checkbox: the click already flipped the box, so put it back to the rule's state
 * and let the parent decide. It flips once the parent's rules say so (after a save and
 * reload); a cancelled confirm or a failed save leaves it as it was. Binding `:checked` alone
 * would not undo the click: the bound value never changed, so Vue never re-patches it.
 */
function onToggle(rule: Rule, event: Event) {
  const box = event.target as HTMLInputElement;
  const enabled = box.checked;
  box.checked = rule.enabled;
  emit('toggle', rule, enabled);
}

function degradedCount(rule: Rule): number {
  return rule.actions.filter((a) => a.status === 'degraded').length;
}
</script>
