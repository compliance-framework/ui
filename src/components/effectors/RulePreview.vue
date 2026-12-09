<template>
  <div class="space-y-4" data-test="rule-preview">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-sm text-gray-500 dark:text-slate-400">
        Evaluates the effect as written against the current subjects, without
        saving it.
      </p>
      <SecondaryButton
        :disabled="disabled || isLoading"
        data-test="preview-run"
        @click="run"
      >
        {{ isLoading ? 'Previewing...' : 'Preview' }}
      </SecondaryButton>
    </div>

    <p v-if="message" class="text-sm text-red-500" data-test="preview-message">
      {{ message }}
    </p>
    <p
      v-else-if="Object.keys(fieldErrors).length"
      class="text-sm text-red-500"
      data-test="preview-invalid"
    >
      The effect has errors; see the fields above.
    </p>

    <template v-if="preview">
      <div
        class="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm"
        data-test="preview-summary"
      >
        <div
          class="flex flex-col rounded-md border border-ccf-300 dark:border-slate-700 p-3"
        >
          <span class="text-xs text-gray-500 dark:text-slate-400"
            >Matching now</span
          >
          <span class="text-gray-900 dark:text-slate-200 font-medium">
            {{ preview.matched }} of {{ preview.evaluated
            }}<span v-if="preview.truncated">+</span>
          </span>
        </div>
        <div
          class="flex flex-col rounded-md border border-ccf-300 dark:border-slate-700 p-3"
        >
          <span class="text-xs text-gray-500 dark:text-slate-400"
            >Evaluation</span
          >
          <span class="text-gray-900 dark:text-slate-200 font-medium"
            >{{ preview.durationMs }} ms</span
          >
        </div>
        <div
          class="flex flex-col rounded-md border border-ccf-300 dark:border-slate-700 p-3"
        >
          <span class="text-xs text-gray-500 dark:text-slate-400"
            >When cost</span
          >
          <span class="text-gray-900 dark:text-slate-200 font-medium">{{
            formatCost(preview.whenCost)
          }}</span>
        </div>
        <div
          class="flex flex-col rounded-md border border-ccf-300 dark:border-slate-700 p-3"
        >
          <span class="text-xs text-gray-500 dark:text-slate-400">Errors</span>
          <span class="text-gray-900 dark:text-slate-200 font-medium">{{
            preview.errors.length
          }}</span>
        </div>
      </div>
      <p
        v-if="preview.truncated"
        class="text-xs text-amber-700 dark:text-amber-400"
      >
        The source has more subjects than a preview evaluates; only the first
        {{ preview.evaluated }} were checked.
      </p>

      <ul
        v-if="preview.warnings.length"
        class="text-sm text-amber-700 dark:text-amber-400 list-disc pl-5"
        data-test="preview-warnings"
      >
        <li v-for="(w, i) in preview.warnings" :key="i">{{ w }}</li>
      </ul>

      <section>
        <h3 class="font-semibold text-gray-900 dark:text-slate-200 mb-2">
          Matching subjects
        </h3>
        <p
          v-if="!preview.subjects.length"
          class="text-sm text-gray-500 dark:text-slate-400"
        >
          Nothing matches now.
        </p>
        <ul
          v-else
          class="divide-y divide-ccf-300 dark:divide-slate-700 text-sm"
        >
          <li
            v-for="s in preview.subjects"
            :key="s.id"
            class="py-2"
            data-test="preview-subject"
          >
            <span class="text-gray-900 dark:text-slate-200">{{
              s.title || s.id
            }}</span>
            <span class="ml-2 font-mono text-xs text-gray-500">{{
              shortId(s.id)
            }}</span>
            <JsonBlock :value="s.document" summary="Subject document" />
          </li>
        </ul>
      </section>

      <section v-for="a in preview.actions" :key="a.index">
        <h3
          class="font-semibold text-gray-900 dark:text-slate-200 mb-2 flex flex-wrap items-center gap-2"
        >
          Action {{ a.index + 1 }}:
          {{ a.effector.agentName || a.effector.agent }} /
          {{ a.effector.action }}
          <StatusTag
            :status="a.effectorStatus"
            :label="`webhook ${a.effectorStatus}`"
          />
          <!-- Whether an agent registers the action (not whether the targets pass). -->
          <StatusTag
            :status="a.status"
            :label="a.status === 'ok' ? 'registered' : a.status"
            data-test="preview-action-registration"
          />
          <StatusTag
            v-if="rejectedCount(a)"
            status="invalid"
            :label="`${rejectedCount(a)} rejected`"
            data-test="preview-action-rejected"
          />
        </h3>
        <p class="text-xs text-gray-500 dark:text-slate-400 mb-2">
          <span v-if="a.cost">Target cost {{ formatCost(a.cost) }} · </span>
          {{ a.targets.length }} target(s)<span v-if="a.targetsTruncated">
            (more not listed)</span
          ><span v-if="a.noTarget">
            · {{ a.noTarget }} subject(s) resolved to no target</span
          >
        </p>
        <table
          v-if="a.targets.length"
          class="w-full text-sm"
          data-test="preview-targets"
        >
          <thead class="bg-gray-50 dark:bg-slate-800">
            <tr>
              <th class="text-left p-2 font-semibold">Target</th>
              <th class="text-left p-2 font-semibold">Subjects</th>
              <th class="text-left p-2 font-semibold">Check</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="t in a.targets"
              :key="t.identity"
              class="border-t border-ccf-300 dark:border-slate-700 align-top"
              data-test="preview-target"
              :data-allowed="t.allowed"
            >
              <td class="p-2">
                <code class="break-all">{{ t.identity }}</code>
                <JsonBlock
                  v-if="t.effect"
                  :value="t.effect"
                  summary="Instance document"
                />
              </td>
              <td class="p-2 text-gray-600 dark:text-slate-400">
                {{ t.subjects.length }}
              </td>
              <td class="p-2">
                <StatusTag v-if="t.allowed" status="ok" label="allowed" />
                <template v-else>
                  <StatusTag status="invalid" label="rejected" />
                  <p class="text-xs text-red-500 mt-1">{{ t.error }}</p>
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="preview.errors.length">
        <h3 class="font-semibold text-gray-900 dark:text-slate-200 mb-2">
          Expression errors
        </h3>
        <table class="w-full text-sm" data-test="preview-errors">
          <thead class="bg-gray-50 dark:bg-slate-800">
            <tr>
              <th class="text-left p-2 font-semibold">Subject</th>
              <th class="text-left p-2 font-semibold">Where</th>
              <th class="text-left p-2 font-semibold">Error</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(e, i) in preview.errors"
              :key="i"
              class="border-t border-ccf-300 dark:border-slate-700 align-top"
            >
              <td class="p-2 font-mono text-xs">{{ shortId(e.subjectId) }}</td>
              <td class="p-2 text-xs">
                {{
                  e.actionIndex == null
                    ? 'when'
                    : `action ${e.actionIndex + 1} target`
                }}
                <code class="block break-all text-gray-500">{{
                  e.expression
                }}</code>
              </td>
              <td class="p-2 text-xs text-red-500">{{ e.error }}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
// POST /api/rules/preview on demand: what matches now, the targets each action resolves to
// (with the format and allowlist checks applied), expression errors and each effector's
// status. A 422 is reported to the parent so it can show the errors next to the fields; a
// preview without errors reports none. Nothing is reported for a failure before validation
// or for a result that came back after the effect was edited.
import { watch } from 'vue';
import SecondaryButton from '@/volt/SecondaryButton.vue';
import JsonBlock from './JsonBlock.vue';
import StatusTag from './StatusTag.vue';
import { shortId } from './format';
import { useRulePreview, type FieldErrors } from '@/composables/effectors';
import type {
  PreviewCost,
  RuleInput,
  RulePreviewAction,
} from '@/types/effectors';

const props = withDefaults(
  defineProps<{
    /** Builds the rule as currently written. */
    input: () => RuleInput;
    disabled?: boolean;
  }>(),
  { disabled: false },
);

const emit = defineEmits<{ 'field-errors': [errors: FieldErrors] }>();

const { preview, fieldErrors, message, isLoading, runPreview, reset } =
  useRulePreview();

// The results describe the effect as it was when previewed: any edit clears them (the
// parent drops the edited field's error itself).
watch(
  () => JSON.stringify(props.input()),
  () => reset(),
);

async function run() {
  const input = props.input();
  const sent = JSON.stringify(input);
  await runPreview(input);
  // Edited while the request ran: the result describes input that is gone. Drop it rather
  // than bring back errors for fields the user already changed.
  if (JSON.stringify(props.input()) !== sent) {
    reset();
    return;
  }
  // A failure before validation (network, 500) says nothing about the fields: its message
  // shows here and the page keeps its errors.
  if (message.value) return;
  emit('field-errors', fieldErrors.value);
}

/** Targets the action's schemes or patterns reject. */
function rejectedCount(a: RulePreviewAction): number {
  return a.targets.filter((t) => !t.allowed).length;
}

function formatCost(cost?: PreviewCost): string {
  if (!cost) return '—';
  return cost.min === cost.max ? `${cost.max}` : `${cost.min}–${cost.max}`;
}
</script>
