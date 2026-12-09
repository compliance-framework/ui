<template>
  <div class="space-y-1" data-test="cel-editor">
    <CodeEditor
      :model-value="modelValue"
      language="cel"
      :language-options="languageOptions"
      :diagnostics="diagnostics"
      :label="label"
      :readonly="readonly"
      :min-height="minHeight"
      max-height="240px"
      tab-moves-focus
      line-wrapping
      gutters="auto"
      @update:model-value="emit('update:modelValue', $event)"
    />
    <p v-if="hint && !error" class="text-xs text-gray-500 dark:text-slate-400">
      {{ hint }}
    </p>
    <ul
      v-if="issues.length"
      class="text-xs text-red-600 dark:text-red-400 space-y-0.5"
      data-test="cel-errors"
    >
      <li v-for="(issue, i) in issues" :key="i">
        <span v-if="issue.row > 1 || issue.col > 1" class="font-mono">
          {{ issue.row }}:{{ issue.col }}
        </span>
        {{ issue.message }}
      </li>
    </ul>
    <ul
      v-if="warnings.length"
      class="text-xs text-amber-700 dark:text-amber-400 space-y-0.5"
      data-test="cel-warnings"
    >
      <li v-for="(w, i) in warnings" :key="i">{{ w }}</li>
    </ul>
  </div>
</template>

<script setup lang="ts">
// A CEL expression editor for rules: CodeMirror with the `cel` mode, completion from the
// rule source's declarations (GET /api/rules/sources), and the API's save-time errors
// ("line 1, col 9: …") shown as diagnostics at their position and listed below. It behaves
// like a form field: Tab moves on (nothing to indent in an expression), Escape reaches the
// page once no completion is open, long expressions wrap, and the gutters appear only when
// they have something to show.
import { computed } from 'vue';
import {
  CodeEditor,
  parseCelIssues,
  type EditorDiagnostic,
  type LanguageOptions,
} from '@/components/code-editor';
import type { RuleSource } from '@/types/effectors';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    label: string;
    /** The rule's source: its declarations drive completion. */
    source?: RuleSource;
    /** The API's error for this expression (a 422 field error). */
    error?: string;
    warnings?: string[];
    hint?: string;
    readonly?: boolean;
    minHeight?: string;
  }>(),
  {
    source: undefined,
    error: undefined,
    warnings: () => [],
    hint: undefined,
    readonly: false,
    minHeight: '64px',
  },
);

const emit = defineEmits<{ 'update:modelValue': [value: string] }>();

const languageOptions = computed<LanguageOptions>(() =>
  props.source
    ? {
        cel: {
          variables: props.source.variables ?? [],
          types: props.source.types ?? [],
          functions: props.source.functions ?? [],
          extensions: props.source.extensions ?? [],
        },
      }
    : {},
);

const issues = computed(() => parseCelIssues(props.error));

const diagnostics = computed<EditorDiagnostic[]>(() =>
  issues.value.map((i) => ({
    row: i.row,
    col: i.col,
    message: i.message,
    severity: 'error',
  })),
);
</script>
