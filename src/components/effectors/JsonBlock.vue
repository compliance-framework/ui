<template>
  <details class="text-xs" :open="open">
    <summary
      class="cursor-pointer select-none text-gray-600 dark:text-slate-400"
    >
      {{ summary }}
    </summary>
    <pre
      class="mt-1 max-h-80 overflow-auto rounded bg-slate-50 dark:bg-slate-800 p-2 font-mono text-gray-800 dark:text-slate-200"
      data-test="json-block"
      >{{ text }}</pre>
  </details>
</template>

<script setup lang="ts">
// Raw JSON, collapsed by default (subject documents, refs, effect documents). Keys are shown
// as received: callers keep them verbatim through camelcaseStopPaths.
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{ value: unknown; summary?: string; open?: boolean }>(),
  { summary: 'JSON', open: false },
);

const text = computed(() => JSON.stringify(props.value, null, 2));
</script>
