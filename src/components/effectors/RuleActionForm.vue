<template>
  <div class="space-y-4" data-test="rule-action-form">
    <div>
      <label
        :for="`${uid}-action`"
        class="inline-block pb-1 dark:text-slate-300"
      >
        Effector action <span class="text-red-500">*</span>
      </label>
      <select
        :id="`${uid}-action`"
        :value="selectedKey"
        class="w-full px-4 py-2 rounded-md border border-ccf-300 dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-slate-300"
        :disabled="disabled"
        data-test="action-picker"
        @change="pick(($event.target as HTMLSelectElement).value)"
      >
        <option value="" disabled>Pick an agent's effector action</option>
        <option v-if="unlisted" :value="selectedKey">
          {{ model.agentName || model.agent }} / {{ model.action }} (not
          registered)
        </option>
        <optgroup
          v-for="group in groups"
          :key="group.agent"
          :label="group.agentName"
        >
          <option
            v-for="a in group.actions"
            :key="a.name"
            :value="keyOf(a.agent, a.name)"
          >
            {{ a.agentName || a.agent }} / {{ a.name }} — {{ a.effect
            }}{{ a.fresh ? '' : ' · offline' }}
          </option>
        </optgroup>
      </select>
      <p v-if="pickerError" class="text-sm text-red-500 mt-1">
        {{ pickerError }}
      </p>
      <p
        v-else-if="!effectorActions.length"
        class="text-xs text-gray-500 dark:text-slate-400 mt-1"
      >
        No agent has registered effector actions. They come from an agent's
        configuration.
      </p>
      <div
        v-if="selected"
        class="mt-2 rounded-md border border-ccf-300 dark:border-slate-700 p-3 text-xs text-gray-600 dark:text-slate-400 space-y-1"
        data-test="action-details"
      >
        <p v-if="selected.description">{{ selected.description }}</p>
        <p>
          Agent <code>{{ selected.agentName || selected.agent }}</code> · plugin
          <code>{{ selected.plugin }}</code> · kind
          <code>{{ selected.effect }}</code> · trigger kinds
          {{ selected.ruleKinds.join(', ') }}
          <StatusTag
            :status="selected.fresh ? 'ok' : 'degraded'"
            :label="selected.fresh ? 'online' : 'offline'"
            class="ml-1"
          />
        </p>
        <p v-if="selected.targets.include.length">
          Targets: <code>{{ selected.targets.include.join(', ') }}</code>
          <span v-if="selected.targets.exclude.length">
            except <code>{{ selected.targets.exclude.join(', ') }}</code>
          </span>
        </p>
      </div>
    </div>

    <fieldset>
      <legend class="pb-1 dark:text-slate-300">
        Target <span class="text-red-500">*</span>
      </legend>
      <div class="flex gap-4 mb-2 text-sm dark:text-slate-300">
        <label class="inline-flex items-center gap-1">
          <input
            v-model="fields.targetMode.value"
            type="radio"
            value="identity"
            :disabled="disabled"
            data-test="target-mode-identity"
          />
          Fixed identity
        </label>
        <label class="inline-flex items-center gap-1">
          <input
            v-model="fields.targetMode.value"
            type="radio"
            value="expr"
            :disabled="disabled"
            data-test="target-mode-expr"
          />
          Expression
        </label>
      </div>
      <template v-if="model.targetMode === 'identity'">
        <!-- An action with accepted schemes: pick the scheme, type the value. -->
        <div
          v-if="schemes.length"
          class="flex flex-col gap-2 sm:flex-row"
          data-test="target-scheme-editor"
        >
          <select
            :id="`${uid}-scheme`"
            :value="currentScheme"
            class="sm:w-56 shrink-0 px-3 py-2 rounded-md border border-ccf-300 dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-slate-300"
            :disabled="disabled"
            aria-label="Target scheme"
            data-test="target-scheme"
            @change="setScheme(($event.target as HTMLSelectElement).value)"
          >
            <option
              v-if="currentScheme && !schemeInfo"
              :value="currentScheme"
              disabled
            >
              {{ currentScheme }} (not accepted)
            </option>
            <option v-for="sc in schemes" :key="sc.name" :value="sc.name">
              {{ sc.name }}
            </option>
          </select>
          <FormInput
            :model-value="identityParts.value"
            :disabled="disabled"
            :placeholder="valuePlaceholder"
            aria-label="Target value"
            data-test="target-value"
            @update:model-value="setValue(String($event ?? ''))"
          />
        </div>
        <FormInput
          v-else
          v-model="fields.identity.value"
          :disabled="disabled"
          :placeholder="identityPlaceholder"
          aria-label="Target identity"
          data-test="target-identity"
        />
        <p
          v-if="shownErrors['target.identity'] && identityTouched"
          class="text-sm text-red-500 mt-1"
          data-test="target-identity-error"
        >
          {{ shownErrors['target.identity'] }}
        </p>
        <div
          v-if="schemeInfo"
          class="mt-1 space-y-0.5 text-xs text-gray-500 dark:text-slate-400"
          data-test="scheme-hints"
        >
          <p>
            <code>{{ schemeInfo.name }}:</code>
            {{ schemeInfo.description || 'value' }}
          </p>
          <p v-if="schemeInfo.valuePattern">
            Format: <code class="break-all">{{ schemeInfo.valuePattern }}</code>
            <span v-if="schemeInfo.example">
              — e.g. <code>{{ schemeInfo.example }}</code></span
            >
          </p>
          <p v-if="selected?.targets.include.length" data-test="include-hints">
            This action only targets
            <code>{{ selected.targets.include.join(', ') }}</code>
            <span v-if="selected.targets.exclude.length">
              except <code>{{ selected.targets.exclude.join(', ') }}</code>
            </span>
          </p>
        </div>
      </template>
      <CelEditor
        v-else
        v-model="fields.expr.value"
        label="Target expression (CEL returning string or list(string))"
        :source="source"
        :error="shownErrors['target.expr']"
        :readonly="disabled"
        hint='CEL returning a scheme:value string or a list of them, e.g. "slack-channel:#" + subject.labels["team"].'
      />
      <div
        v-if="model.targetMode === 'expr' && schemes.length"
        class="mt-1 text-xs text-gray-500 dark:text-slate-400"
        data-test="expr-scheme-hints"
      >
        <p>
          {{ selected?.name }} accepts
          {{ schemes.length === 1 ? 'this scheme' : 'these schemes' }}; other
          identities are rejected (the preview flags them):
        </p>
        <ul class="mt-0.5 space-y-0.5">
          <li v-for="sc in schemes" :key="sc.name">
            <code>{{ sc.name }}:</code> {{ sc.description || 'value' }}
            <span v-if="sc.example">
              — e.g. <code>{{ sc.example }}</code></span
            >
          </li>
        </ul>
        <p v-if="selected?.targets.include.length" class="mt-0.5">
          Allowed: <code>{{ selected.targets.include.join(', ') }}</code>
          <span v-if="selected.targets.exclude.length">
            except <code>{{ selected.targets.exclude.join(', ') }}</code>
          </span>
        </p>
      </div>
    </fieldset>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div>
        <label
          :for="`${uid}-delay`"
          class="inline-block pb-1 dark:text-slate-300"
          >Delay</label
        >
        <FormInput
          :id="`${uid}-delay`"
          v-model="fields.delay.value"
          :disabled="disabled"
          placeholder="7d"
          data-test="action-delay"
        />
        <p v-if="shownErrors.delay" class="text-sm text-red-500 mt-1">
          {{ shownErrors.delay }}
        </p>
        <p v-else class="text-xs text-gray-500 dark:text-slate-400 mt-1">
          Wait this long after the effect's trigger matches.
        </p>
      </div>
      <div>
        <label
          :for="`${uid}-repeat`"
          class="inline-block pb-1 dark:text-slate-300"
          >Repeat</label
        >
        <FormInput
          :id="`${uid}-repeat`"
          v-model="fields.repeat.value"
          :disabled="disabled"
          placeholder="24h"
          data-test="action-repeat"
        />
        <p v-if="shownErrors.repeat" class="text-sm text-red-500 mt-1">
          {{ shownErrors.repeat }}
        </p>
        <p v-else class="text-xs text-gray-500 dark:text-slate-400 mt-1">
          Deliver again at this interval while active.
        </p>
      </div>
      <div>
        <label :for="`${uid}-max`" class="inline-block pb-1 dark:text-slate-300"
          >Max repeats</label
        >
        <FormInput
          :id="`${uid}-max`"
          :model-value="model.maxRepeats ?? ''"
          type="number"
          min="0"
          :disabled="disabled"
          data-test="action-max-repeats"
          @update:model-value="setMaxRepeats"
        />
        <p v-if="shownErrors['max-repeats']" class="text-sm text-red-500 mt-1">
          {{ shownErrors['max-repeats'] }}
        </p>
      </div>
    </div>

    <EffectorParamsForm
      v-if="
        selected &&
        (hasParams(selected.params) || countSet(fields.params.value) > 0)
      "
      :key="selectedKey"
      v-model="fields.params.value"
      :params="selected.params"
      :errors="paramServerErrors"
      :disabled="disabled"
      :rule-kind="ruleKind"
      :repeat="fields.repeat.value"
    />

    <ul
      v-if="otherErrors.length"
      class="text-sm text-red-500 space-y-0.5"
      data-test="action-other-errors"
    >
      <li v-for="[key, msg] in otherErrors" :key="key">{{ key }}: {{ msg }}</li>
    </ul>
  </div>
</template>

<script setup lang="ts">
// One rule action: the agent and its effector action (registered by the agent, read-only
// here), the target (a fixed identity checked against the scheme's value-pattern, or a CEL
// expression), and the timing. Server errors are this action's 422 field errors, unprefixed.
import { computed, ref, useId, watch } from 'vue';
import FormInput from '@/components/forms/FormInput.vue';
import CelEditor from './CelEditor.vue';
import StatusTag from './StatusTag.vue';
import EffectorParamsForm from './EffectorParamsForm.vue';
import {
  groupByAgent,
  scopedFieldErrors,
  type FieldErrors,
} from '@/composables/effectors';
import {
  acceptedSchemes,
  placeholderIdentity,
  splitIdentity,
  type RuleActionDraft,
} from './drafts';
import { countSet, hasParams, pruneParams } from './params';
import { validateActionDraft } from './validate';
import type { EffectorAction, RuleKind, RuleSource } from '@/types/effectors';

const model = defineModel<RuleActionDraft>({ required: true });

const props = withDefaults(
  defineProps<{
    effectorActions: EffectorAction[];
    source?: RuleSource;
    /** The rule's kind: the params form shows only the transitions it can have. */
    ruleKind?: RuleKind;
    errors?: FieldErrors;
    disabled?: boolean;
  }>(),
  {
    source: undefined,
    ruleKind: undefined,
    errors: () => ({}),
    disabled: false,
  },
);

const uid = `rule-action-${useId()}`;

// Each field writes a new draft (never mutates the parent's object).
function field<K extends keyof RuleActionDraft>(key: K) {
  return computed({
    get: () => model.value[key],
    set: (v: RuleActionDraft[K]) => {
      model.value = { ...model.value, [key]: v };
    },
  });
}
const fields = {
  targetMode: field('targetMode'),
  identity: field('identity'),
  expr: field('expr'),
  delay: field('delay'),
  repeat: field('repeat'),
  params: field('params'),
};
const SEP = '::';
const keyOf = (agent: string, action: string) =>
  agent || action ? `${agent}${SEP}${action}` : '';

const groups = computed(() => groupByAgent(props.effectorActions));

const selectedKey = computed(() =>
  keyOf(model.value.agent, model.value.action),
);

const selected = computed(() =>
  props.effectorActions.find(
    (a) => a.agent === model.value.agent && a.name === model.value.action,
  ),
);

const unlisted = computed(() => !!selectedKey.value && !selected.value);

const clientErrors = computed(() =>
  validateActionDraft(model.value, selected.value),
);

// ── Server errors ────────────────────────────────────────────────────────────────────
// The API's errors describe the action as it was sent: editing a field drops its errors
// (the params form does the same per parameter), so the field's own checks show again.

/** The server error keys each draft field answers to. */
const DRAFT_ERROR_KEYS: Partial<Record<keyof RuleActionDraft, string[]>> = {
  agent: ['effector.agent', 'effector.action', 'effector'],
  action: ['effector.agent', 'effector.action', 'effector'],
  targetMode: ['target.identity', 'target.expr', 'target'],
  identity: ['target.identity', 'target'],
  expr: ['target.expr', 'target'],
  delay: ['delay'],
  repeat: ['repeat', 'max-repeats'],
  maxRepeats: ['max-repeats'],
  params: ['params'],
};

const dismissed = ref(new Set<string>());
watch(
  () => props.errors,
  () => {
    dismissed.value = new Set();
  },
);
watch(model, (next, prev) => {
  const keys = (Object.keys(DRAFT_ERROR_KEYS) as (keyof RuleActionDraft)[])
    .filter((k) => next[k] !== prev[k])
    .flatMap((k) => DRAFT_ERROR_KEYS[k] ?? []);
  if (keys.length) dismissed.value = new Set([...dismissed.value, ...keys]);
});

const serverErrors = computed<FieldErrors>(() =>
  Object.fromEntries(
    Object.entries(props.errors).filter(([k]) => !dismissed.value.has(k)),
  ),
);

/** Server errors win; client errors fill in. */
const shownErrors = computed<FieldErrors>(() => ({
  ...clientErrors.value,
  ...serverErrors.value,
}));

/** The API's `params.<path>` errors, keyed by path for the params form. */
const paramServerErrors = computed(() =>
  scopedFieldErrors(props.errors, 'params.'),
);

const pickerError = computed(
  () =>
    serverErrors.value['effector.agent'] ??
    serverErrors.value['effector.action'] ??
    serverErrors.value.effector,
);

/** Keys a field of this form shows (parameters are the params form's). */
const SHOWN_KEYS = new Set([
  'effector.agent',
  'effector.action',
  'effector',
  'target.identity',
  'target.expr',
  'delay',
  'repeat',
  'max-repeats',
]);

/** Server errors no field shows, such as a bare `target` or `params`. */
const otherErrors = computed(() =>
  Object.entries(serverErrors.value).filter(
    ([k]) => !SHOWN_KEYS.has(k) && !k.startsWith('params.'),
  ),
);

const identityPlaceholder = computed(
  () =>
    placeholderIdentity(selected.value, schemes.value[0]?.name) ??
    schemes.value[0]?.example ??
    'slack-channel:#platform',
);

// ── Target: the scheme is picked from the schemes the action accepts ─────────────────

/** Only the schemes the chosen action accepts: a rule can't pick one it would reject. */
const schemes = computed(() => acceptedSchemes(selected.value));

const identityParts = computed(() => splitIdentity(model.value.identity));

// The scheme picked before any value is typed (the identity is still empty).
const pendingScheme = ref('');

/** The identity's scheme, else the one picked, else the first accepted one. */
const currentScheme = computed(
  () =>
    identityParts.value.scheme ||
    (schemes.value.some((sc) => sc.name === pendingScheme.value)
      ? pendingScheme.value
      : '') ||
    schemes.value[0]?.name ||
    '',
);

const schemeInfo = computed(() =>
  schemes.value.find((sc) => sc.name === currentScheme.value),
);

const valuePlaceholder = computed(() => {
  const ex = placeholderIdentity(selected.value, currentScheme.value);
  return ex ? splitIdentity(ex).value : 'value';
});

function setScheme(scheme: string) {
  // A value written for another scheme rarely fits this one: start it over.
  pendingScheme.value = scheme;
  model.value = { ...model.value, identity: '' };
}

function setValue(value: string) {
  const scheme = currentScheme.value;
  model.value = { ...model.value, identity: value ? `${scheme}:${value}` : '' };
}

// Don't flag an empty identity before the user has typed one.
const identityTouched = ref(
  !!model.value.identity || !!props.errors['target.identity'],
);
watch(
  () => model.value.identity,
  (v) => {
    if (v) identityTouched.value = true;
  },
);
watch(
  () => props.errors,
  (e) => {
    if (e['target.identity']) identityTouched.value = true;
  },
);

function pick(key: string) {
  const [agent, action] = key.split(SEP);
  const a = props.effectorActions.find(
    (x) => x.agent === agent && x.name === action,
  );
  // Keep the identity only if the new action accepts its scheme, and only the parameters
  // the new action can take.
  const { scheme } = splitIdentity(model.value.identity);
  const keepIdentity =
    !scheme || acceptedSchemes(a).some((sc) => sc.name === scheme);
  pendingScheme.value = '';
  model.value = {
    ...model.value,
    agent,
    action,
    agentName: a?.agentName ?? model.value.agentName,
    identity: keepIdentity ? model.value.identity : '',
    params: pruneParams(a?.params, model.value.params),
  };
}

function setMaxRepeats(value: unknown) {
  const n = value === '' || value == null ? null : Number(value);
  model.value = {
    ...model.value,
    maxRepeats: n == null || Number.isNaN(n) ? null : n,
  };
}

defineExpose({ clientErrors });
</script>
