<template>
  <span
    class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap"
    :class="classes"
    :data-status="status"
    >{{ label ?? status }}</span
  >
</template>

<script setup lang="ts">
// A status chip for rule actions (ok, degraded), effector webhooks (not-set, pending-verify,
// ready, failing), effect states and applied statuses.
import { computed } from 'vue';

const props = defineProps<{ status?: string; label?: string }>();

const GOOD = new Set(['ok', 'ready', 'applied', 'active', 'fresh', 'enabled']);
const WARN = new Set([
  'degraded',
  'pending-verify',
  'pending',
  'waiting',
  'in-progress',
  'stale',
  'finished',
]);
const BAD = new Set(['failing', 'failed', 'error', 'invalid']);

const classes = computed(() => {
  const s = props.status ?? '';
  if (GOOD.has(s))
    return 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300';
  if (WARN.has(s))
    return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300';
  if (BAD.has(s))
    return 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300';
  return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
});
</script>
