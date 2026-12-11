<template>
  <div class="space-y-4" data-test="rule-form">
    <div class="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-4 items-end">
      <div>
        <label for="rule-name" class="inline-block pb-1 dark:text-slate-300">
          Name <span class="text-red-500">*</span>
        </label>
        <FormInput
          id="rule-name"
          v-model="fields.name.value"
          :disabled="disabled"
          placeholder="Repos keep branch protection"
          data-test="rule-name"
        />
        <p v-if="errors.name" class="text-sm text-red-500 mt-1">
          {{ errors.name }}
        </p>
      </div>
      <label
        v-if="!isEdit"
        class="inline-flex items-center gap-2 pb-2 dark:text-slate-300"
      >
        <input
          v-model="fields.enabled.value"
          type="checkbox"
          :disabled="disabled"
          data-test="rule-enabled"
        />
        Enabled
      </label>
    </div>

    <div>
      <label
        for="rule-description"
        class="inline-block pb-1 dark:text-slate-300"
        >Description</label
      >
      <FormInput
        id="rule-description"
        v-model="fields.description.value"
        :disabled="disabled"
        placeholder="Re-apply the baseline when branch protection evidence fails"
      />
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div>
        <label for="rule-source" class="inline-block pb-1 dark:text-slate-300">
          Source <span class="text-red-500">*</span>
        </label>
        <select
          id="rule-source"
          v-model="fields.source.value"
          class="w-full px-4 py-2 rounded-md border border-ccf-300 dark:border-slate-700 bg-white dark:bg-slate-900 dark:text-slate-300 disabled:bg-neutral-100 disabled:dark:bg-slate-800"
          :disabled="disabled || isEdit"
          data-test="rule-source"
        >
          <option v-if="!sources.length" :value="model.source">
            {{ model.source }}
          </option>
          <option v-for="s in sources" :key="s.name" :value="s.name">
            {{ s.name }}
          </option>
        </select>
        <p v-if="errors['trigger.source']" class="text-sm text-red-500 mt-1">
          {{ errors['trigger.source'] }}
        </p>
        <p
          v-else-if="selectedSource"
          class="text-xs text-gray-500 dark:text-slate-400 mt-1"
        >
          {{ selectedSource.description }}
          <span v-if="isEdit">An effect's source can't change.</span>
        </p>
      </div>
      <div>
        <label for="rule-for" class="inline-block pb-1 dark:text-slate-300"
          >For</label
        >
        <FormInput
          id="rule-for"
          v-model="fields.for.value"
          :disabled="disabled"
          placeholder="30m"
          data-test="rule-for"
        />
        <p v-if="forError" class="text-sm text-red-500 mt-1">
          {{ forError }}
        </p>
        <p v-else class="text-xs text-gray-500 dark:text-slate-400 mt-1">
          How long the condition must hold for a subject before it counts (15m,
          24h, 7d). Empty: at once.
        </p>
      </div>
    </div>

    <div>
      <span class="inline-block pb-1 dark:text-slate-300">
        When <span class="text-red-500">*</span>
      </span>
      <CelEditor
        v-model="fields.when.value"
        label="When (CEL condition over subject)"
        :source="selectedSource"
        :error="errors['trigger.when']"
        :warnings="whenWarnings"
        :readonly="disabled"
        min-height="96px"
        hint='CEL returning bool over subject and now, e.g. subject.status == "not-satisfied". Ctrl-Space completes.'
      />
    </div>
  </div>
</template>

<script setup lang="ts">
// A rule's own fields: name, description, source (only `evidence` in phase 1), the `when`
// condition and `for`. Errors are the API's 422 field errors, keyed by path.
import { computed } from 'vue';
import FormInput from '@/components/forms/FormInput.vue';
import CelEditor from './CelEditor.vue';
import { isDuration, type RuleFormModel } from './drafts';
import type { RuleSource } from '@/types/effectors';
import type { FieldErrors } from '@/composables/effectors';

const model = defineModel<RuleFormModel>({ required: true });

const props = withDefaults(
  defineProps<{
    sources: RuleSource[];
    errors?: FieldErrors;
    warnings?: string[];
    isEdit?: boolean;
    disabled?: boolean;
  }>(),
  { errors: () => ({}), warnings: () => [], isEdit: false, disabled: false },
);

// Each field writes a new form object (never mutates the parent's).
function field<K extends keyof RuleFormModel>(key: K) {
  return computed({
    get: () => model.value[key],
    set: (v: RuleFormModel[K]) => {
      model.value = { ...model.value, [key]: v };
    },
  });
}
const fields = {
  name: field('name'),
  enabled: field('enabled'),
  description: field('description'),
  source: field('source'),
  for: field('for'),
  when: field('when'),
};

const selectedSource = computed(() =>
  props.sources.find((s) => s.name === model.value.source),
);

const forError = computed(
  () =>
    props.errors['trigger.for'] ??
    (isDuration(model.value.for)
      ? undefined
      : 'Use a number and a unit (s, m, h, d), such as 30m or 7d.'),
);

const whenWarnings = computed(() =>
  props.warnings
    .filter((w) => w.startsWith('trigger.when: '))
    .map((w) => w.slice('trigger.when: '.length)),
);
</script>
