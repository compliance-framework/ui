<template>
  <div data-test="rule-action-list">
    <p
      v-if="!actions.length"
      class="text-sm text-gray-500 dark:text-slate-400"
      data-test="actions-empty"
    >
      No actions yet. An effect needs at least one action to do anything.
    </p>
    <ul v-else class="divide-y divide-ccf-300 dark:divide-slate-700">
      <li
        v-for="(a, i) in actions"
        :key="a.id ?? i"
        class="py-3 flex flex-wrap items-start justify-between gap-3"
        data-test="rule-action-row"
      >
        <div class="min-w-0 space-y-1">
          <p class="font-medium text-gray-900 dark:text-slate-200">
            {{ a.agentName || a.agent }} / {{ a.action }}
            <StatusTag v-if="a.status" :status="a.status" class="ml-1" />
          </p>
          <p class="text-xs text-gray-600 dark:text-slate-400">
            {{ a.targetMode === 'expr' ? 'Target expression' : 'Target' }}:
            <code class="break-all">{{ targetSummary(a) }}</code>
          </p>
          <p
            v-if="timingOf(a)"
            class="text-xs text-gray-500 dark:text-slate-400"
            data-test="rule-action-timing"
          >
            {{ timingOf(a) }}
          </p>
          <div
            v-if="paramLeaves(a.params).length"
            class="text-xs text-gray-600 dark:text-slate-400"
            data-test="rule-action-params"
          >
            <span class="text-gray-500 dark:text-slate-400">Parameters:</span>
            <dl class="mt-0.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
              <template v-for="leaf in paramLeaves(a.params)" :key="leaf.path">
                <dt :title="leaf.path" data-test="rule-action-param-label">
                  <template v-if="schemaOf(a)">{{
                    paramLabel(schemaOf(a), leaf.path)
                  }}</template>
                  <code v-else>{{ leaf.path }}</code>
                </dt>
                <dd class="min-w-0">
                  <code
                    class="whitespace-pre-wrap break-all text-gray-800 dark:text-slate-200"
                    >{{ formatParamDisplay(leaf.value) }}</code
                  >
                </dd>
              </template>
            </dl>
          </div>
          <p
            v-for="(msg, field) in errorsFor(i)"
            :key="field"
            :title="String(field)"
            class="text-xs text-red-500"
            data-test="rule-action-error"
          >
            {{ errorLabel(a, String(field)) }}: {{ msg }}
          </p>
        </div>
        <div v-if="editable" class="flex gap-2">
          <TertiaryButton
            data-test="rule-action-edit"
            :disabled="disabled"
            @click="emit('edit', i)"
          >
            Edit
          </TertiaryButton>
          <!-- The title sits on a wrapper: a disabled button gets no hover. -->
          <span :title="isLastKept ? LAST_ACTION_HINT : undefined">
            <TertiaryButton
              data-test="rule-action-remove"
              :disabled="disabled || isLastKept"
              :aria-label="
                isLastKept ? `Remove (${LAST_ACTION_HINT})` : undefined
              "
              @click="emit('remove', i)"
            >
              Remove
            </TertiaryButton>
          </span>
        </div>
      </li>
    </ul>
    <p
      v-if="errors.actions"
      class="mt-2 text-sm text-red-500"
      data-test="actions-error"
    >
      {{ errors.actions }}
    </p>
    <div v-if="editable" class="mt-3">
      <SecondaryButton
        data-test="rule-action-add"
        :disabled="disabled"
        @click="emit('add')"
      >
        Add action
      </SecondaryButton>
    </div>
  </div>
</template>

<script setup lang="ts">
// A rule's actions with their status. Adding, editing and removing are emitted: on a saved
// rule each is its own request (actions are resources); on a new rule they are drafts.
import { computed } from 'vue';
import { TOOLTIPS } from '@/config/tooltips';
import SecondaryButton from '@/volt/SecondaryButton.vue';
import TertiaryButton from '@/volt/TertiaryButton.vue';
import StatusTag from './StatusTag.vue';
import { targetSummary, type RuleActionDraft } from './drafts';
import { formatParamValue, paramLabel, paramLeaves } from './params';
import type { EffectorAction, ParamSchema } from '@/types/effectors';
import { scopedFieldErrors, type FieldErrors } from '@/composables/effectors';

const props = withDefaults(
  defineProps<{
    actions: RuleActionDraft[];
    editable?: boolean;
    disabled?: boolean;
    /**
     * The rule's 422 field errors; `actions[i].…` entries are shown on row i, a bare
     * `actions` below the list.
     */
    errors?: FieldErrors;
    /** A saved effect keeps its last action: removing it is disabled. */
    keepLast?: boolean;
    /**
     * The registered effector actions: their parameter schemas title the values. An action
     * not among them shows its parameters by dotted key.
     */
    effectorActions?: EffectorAction[];
  }>(),
  {
    editable: false,
    disabled: false,
    errors: () => ({}),
    keepLast: false,
    effectorActions: () => [],
  },
);

function schemaOf(a: RuleActionDraft): ParamSchema | undefined {
  return (
    props.effectorActions.find(
      (x) => x.agent === a.agent && x.name === a.action,
    )?.params?.schema ?? undefined
  );
}

/**
 * A field error's label: a parameter (`params.on.activated.title`) titled the way the
 * card labels it ("What happens in Slack › When it fires › Title"); other fields, and
 * parameters of an action without a known schema, by their key.
 */
function errorLabel(a: RuleActionDraft, field: string): string {
  const schema = schemaOf(a);
  return schema && field.startsWith('params.')
    ? paramLabel(schema, field.slice('params.'.length))
    : field;
}

/** Booleans as On/Off; everything else as the params form writes it. */
function formatParamDisplay(v: unknown): string {
  if (typeof v === 'boolean') return v ? 'On' : 'Off';
  return formatParamValue(v);
}

/** "Delay 7d · Repeat every 24h, up to 3". */
function timingOf(a: RuleActionDraft): string {
  return [
    a.delay && `Delay ${a.delay}`,
    a.repeat &&
      `Repeat every ${a.repeat}${a.maxRepeats ? `, up to ${a.maxRepeats}` : ''}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

const LAST_ACTION_HINT = TOOLTIPS['effect.actions.keepLast'];

const isLastKept = computed(() => props.keepLast && props.actions.length === 1);

const emit = defineEmits<{
  add: [];
  edit: [index: number];
  remove: [index: number];
}>();

function errorsFor(i: number): FieldErrors {
  return scopedFieldErrors(props.errors, `actions[${i}].`);
}
</script>
