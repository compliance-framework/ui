<template>
  <div class="space-y-1" :data-test="`param-${path}`" :data-param-path="path">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <!-- The "set" badge stays out of the label: the field's accessible name is its title. -->
      <span class="inline-flex items-baseline gap-1">
        <label
          :id="labelId"
          :for="inputId"
          class="text-sm font-medium text-gray-800 dark:text-slate-200"
        >
          {{ label }}
        </label>
        <span
          v-if="isSet && !locked"
          class="rounded bg-ccf-100 dark:bg-slate-700 px-1.5 py-0.5 text-[10px] font-normal uppercase tracking-wide text-ccf-700 dark:text-slate-200"
          data-test="param-set"
          >set</span
        >
      </span>
      <!-- Also offered on a locked field the rule still sets (locked after it was saved):
           the value has to go before the action can be saved again. -->
      <button
        v-if="isSet && !disabled"
        type="button"
        class="text-xs text-blue-600 hover:underline dark:text-blue-400"
        :data-test="`param-reset-${path}`"
        @click="emit('reset')"
      >
        {{ locked ? "Remove the effect's value" : 'Reset to default' }}
      </button>
    </div>
    <p
      v-if="schema.description"
      class="text-xs text-gray-500 dark:text-slate-400"
    >
      {{ schema.description }}
    </p>

    <!-- Locked: the operator's value, read-only. -->
    <div
      v-if="locked"
      class="rounded-md border border-dashed border-ccf-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm"
      data-test="param-locked"
    >
      <code
        :id="inputId"
        class="whitespace-pre-wrap break-all text-gray-800 dark:text-slate-200"
        >{{ display(defaultValue) || '—' }}</code
      >
      <p class="mt-1 text-xs text-amber-700 dark:text-amber-300">
        Locked by the operator: effects can't change it.
      </p>
    </div>

    <select
      v-else-if="kind === 'enum'"
      :id="inputId"
      :value="isSet ? String(value) : ''"
      :disabled="disabled"
      :class="inputClass"
      data-test="param-input"
      @change="onEnum(($event.target as HTMLSelectElement).value)"
    >
      <option value="">Default ({{ display(defaultValue) || 'none' }})</option>
      <option v-for="opt in enumOptions" :key="opt" :value="opt">
        {{ opt }}
      </option>
    </select>

    <label
      v-else-if="kind === 'boolean'"
      class="inline-flex items-center gap-2 text-sm dark:text-slate-300"
    >
      <!-- Named by the title only, not by the On/Off text of the wrapping label. -->
      <input
        :id="inputId"
        type="checkbox"
        role="switch"
        :aria-labelledby="labelId"
        class="peer sr-only"
        :checked="Boolean(isSet ? value : defaultValue)"
        :disabled="disabled"
        data-test="param-input"
        @change="emit('set', ($event.target as HTMLInputElement).checked)"
      />
      <span
        class="relative inline-block h-5 w-9 shrink-0 rounded-full bg-gray-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-blue-600 peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-400 dark:bg-slate-600 dark:peer-checked:bg-sky-500"
        aria-hidden="true"
      ></span>
      <span>{{ (isSet ? value : defaultValue) ? 'On' : 'Off' }}</span>
      <span v-if="!isSet" class="text-xs text-gray-500 dark:text-slate-400"
        >(default)</span
      >
    </label>

    <input
      v-else-if="kind === 'integer'"
      :id="inputId"
      type="number"
      step="1"
      :min="schema.minimum"
      :max="schema.maximum"
      :value="isSet ? value : ''"
      :placeholder="display(defaultValue)"
      :disabled="disabled"
      :class="inputClass"
      data-test="param-input"
      @input="onInteger(($event.target as HTMLInputElement).value)"
    />

    <div
      v-else-if="kind === 'multi'"
      :id="inputId"
      role="group"
      class="flex flex-wrap gap-3 text-sm dark:text-slate-300"
      data-test="param-input"
    >
      <label
        v-for="opt in schema.items?.enum ?? []"
        :key="opt"
        class="inline-flex items-center gap-1"
      >
        <input
          type="checkbox"
          :checked="selectedList.includes(opt)"
          :disabled="disabled"
          :data-test="`param-option-${opt}`"
          @change="onToggle(opt, ($event.target as HTMLInputElement).checked)"
        />
        {{ opt }}
      </label>
      <span v-if="!isSet" class="text-xs text-gray-500 dark:text-slate-400"
        >(default)</span
      >
    </div>

    <template v-else-if="kind === 'template'">
      <textarea
        :id="inputId"
        ref="textarea"
        rows="3"
        :value="isSet ? String(value) : ''"
        :placeholder="display(defaultValue)"
        :disabled="disabled"
        :class="[inputClass, 'font-mono text-sm']"
        data-test="param-input"
        @input="onText(($event.target as HTMLTextAreaElement).value)"
      ></textarea>
      <details
        v-if="variables.length"
        class="text-xs text-gray-600 dark:text-slate-400"
        data-test="param-variables"
      >
        <summary class="cursor-pointer select-none">
          Template variables ({{ variables.length }})
        </summary>
        <ul class="mt-1 space-y-0.5">
          <li v-for="v in variables" :key="v.name">
            <button
              type="button"
              class="font-mono text-blue-600 hover:underline dark:text-blue-400 disabled:no-underline"
              :disabled="disabled"
              :title="`Insert ${tokenOf(v.name)}`"
              @click="insertVariable(v.name)"
            >
              {{ tokenOf(v.name) }}
            </button>
            <span v-if="v.description"> — {{ v.description }}</span>
          </li>
        </ul>
      </details>
    </template>

    <input
      v-else-if="kind === 'string'"
      :id="inputId"
      type="text"
      :value="isSet ? String(value) : ''"
      :placeholder="display(defaultValue)"
      :disabled="disabled"
      :class="inputClass"
      data-test="param-input"
      @input="onText(($event.target as HTMLInputElement).value)"
    />

    <p v-else class="text-xs text-gray-500 dark:text-slate-400">
      This parameter can't be edited here.
      <code v-if="isSet">{{ display(value) }}</code>
    </p>

    <p
      v-if="error"
      class="text-sm text-red-500"
      :data-test="`param-error-${path}`"
    >
      {{ error }}
    </p>
  </div>
</template>

<script setup lang="ts">
// One leaf of an effector action's parameter schema. The value is undefined when the rule
// doesn't set it: the field then shows the default (the operator's, else the schema's) as
// placeholder or current state, and only an edit emits `set`. Emptying a text field, or
// picking "Default", emits `reset`, which removes the key from the rule's params.
import { computed, nextTick, ref, useId } from 'vue';
import type { ParamSchema } from '@/types/effectors';
import { formatParamValue, humanize } from './params';

const props = withDefaults(
  defineProps<{
    path: string;
    fieldKey: string;
    schema: ParamSchema;
    /** The rule's value; undefined when unset. */
    value?: unknown;
    defaultValue?: unknown;
    locked?: boolean;
    error?: string;
    disabled?: boolean;
  }>(),
  {
    value: undefined,
    defaultValue: undefined,
    locked: false,
    error: undefined,
    disabled: false,
  },
);

const emit = defineEmits<{ set: [value: unknown]; reset: [] }>();

const inputId = `param-${useId()}`;
const labelId = `${inputId}-label`;
const inputClass =
  'w-full px-3 py-2 rounded-md border border-ccf-300 dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-slate-300 disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:dark:bg-slate-800 outline-none focus:border-slate-500';

const label = computed(() => props.schema.title || humanize(props.fieldKey));
const isSet = computed(() => props.value !== undefined);

type Kind =
  'enum' | 'boolean' | 'integer' | 'multi' | 'template' | 'string' | 'other';
const kind = computed<Kind>(() => {
  const s = props.schema;
  switch (s.type) {
    case 'string':
      if (s.enum?.length) return 'enum';
      return s.format === 'template' ? 'template' : 'string';
    case 'boolean':
      return 'boolean';
    case 'integer':
      return 'integer';
    case 'array':
      return s.items?.enum?.length ? 'multi' : 'other';
    default:
      return 'other';
  }
});

const variables = computed(() => props.schema['x-ccf-variables'] ?? []);

// "Default (dry-run)" stands for the default: it isn't listed again, unless the rule sets
// that value itself (so the select still shows it).
const enumOptions = computed(() =>
  (props.schema.enum ?? []).filter(
    (o) => o !== props.defaultValue || (isSet.value && props.value === o),
  ),
);

const selectedList = computed<string[]>(() => {
  const v = isSet.value ? props.value : props.defaultValue;
  return Array.isArray(v) ? (v as string[]) : [];
});

const display = formatParamValue;

function onEnum(v: string) {
  if (v === '') emit('reset');
  else emit('set', v);
}

function onText(v: string) {
  if (v === '') emit('reset');
  else emit('set', v);
}

function onInteger(raw: string) {
  if (raw.trim() === '') {
    emit('reset');
    return;
  }
  const n = Number(raw);
  // Keep invalid input visible as a client error rather than dropping it.
  emit('set', Number.isNaN(n) ? raw : n);
}

function onToggle(opt: string, checked: boolean) {
  const current = new Set(selectedList.value);
  if (checked) current.add(opt);
  else current.delete(opt);
  // Keep the schema's order.
  emit(
    'set',
    (props.schema.items?.enum ?? []).filter((o) => current.has(o)),
  );
}

const textarea = ref<HTMLTextAreaElement>();

const tokenOf = (name: string) => `{{${name}}}`;

/** Inserts `{{name}}` at the cursor (or the end) of the template. */
async function insertVariable(name: string) {
  const token = tokenOf(name);
  const current = isSet.value ? String(props.value) : '';
  const el = textarea.value;
  const start = el?.selectionStart ?? current.length;
  const end = el?.selectionEnd ?? current.length;
  emit('set', current.slice(0, start) + token + current.slice(end));
  await nextTick();
  if (el) {
    el.focus();
    el.setSelectionRange(start + token.length, start + token.length);
  }
}
</script>
