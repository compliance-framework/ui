<template>
  <PageHeader>{{ isEdit ? 'Edit rule' : 'New rule' }}</PageHeader>
  <PageSubHeader>
    A trigger (when) and actions (do). Effects are created per action and
    target.
  </PageSubHeader>

  <div class="mt-6 space-y-6">
    <p v-if="loadFailed" class="text-red-500">Error loading the rule.</p>
    <template v-else>
      <Message
        v-if="message"
        severity="error"
        variant="outlined"
        data-test="rule-message"
      >
        {{ message }}
      </Message>
      <Message
        v-if="unscopedWarnings.length"
        severity="warn"
        variant="outlined"
        data-test="rule-warnings"
      >
        <ul>
          <li v-for="(w, i) in unscopedWarnings" :key="i">{{ w }}</li>
        </ul>
      </Message>

      <PageCard>
        <h2
          class="text-lg font-semibold text-gray-900 dark:text-slate-200 mb-4"
        >
          Trigger
        </h2>
        <RuleForm
          v-model="form"
          :sources="sources"
          :errors="fieldErrors"
          :warnings="warnings"
          :is-edit="isEdit"
          :disabled="saving"
        />
      </PageCard>

      <PageCard>
        <h2
          class="text-lg font-semibold text-gray-900 dark:text-slate-200 mb-1"
        >
          Actions
        </h2>
        <RuleActionList :actions="actions" :errors="fieldErrors" />
      </PageCard>

      <PageCard>
        <h2
          class="text-lg font-semibold text-gray-900 dark:text-slate-200 mb-4"
        >
          Preview
        </h2>
        <RulePreview
          :input="previewInput"
          :disabled="saving || !form.when.trim()"
          @field-errors="onPreviewErrors"
        />
      </PageCard>

      <PageCard v-if="isEdit">
        <h2
          class="text-lg font-semibold text-gray-900 dark:text-slate-200 mb-4"
        >
          Recent expression errors
        </h2>
        <RuleErrors :errors="ruleErrors" :actions="savedActions" />
      </PageCard>

      <div class="flex justify-end gap-2">
        <RouterLinkButton :to="cancelRoute">Cancel</RouterLinkButton>
        <PrimaryButton
          :disabled="saving || !canSave"
          data-test="rule-save"
          @click="save"
        >
          {{ saving ? 'Saving...' : isEdit ? 'Save rule' : 'Create rule' }}
        </PrimaryButton>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useToast } from 'primevue/usetoast';
import Message from '@/volt/Message.vue';
import PrimaryButton from '@/volt/PrimaryButton.vue';
import PageHeader from '@/components/PageHeader.vue';
import PageSubHeader from '@/components/PageSubHeader.vue';
import PageCard from '@/components/PageCard.vue';
import RouterLinkButton from '@/components/RouterLinkButton.vue';
import RuleForm from '@/components/effectors/RuleForm.vue';
import RuleActionList from '@/components/effectors/RuleActionList.vue';
import RulePreview from '@/components/effectors/RulePreview.vue';
import RuleErrors from '@/components/effectors/RuleErrors.vue';
import {
  draftFromAction,
  emptyRuleForm,
  isDuration,
  ruleFormFrom,
  ruleInputFrom,
  type RuleActionDraft,
  type RuleFormModel,
} from '@/components/effectors/drafts';
import {
  errorMessage,
  fieldErrorsOf,
  useRules,
  useRuleSources,
  type FieldErrors,
} from '@/composables/effectors';
import type { Rule, RuleAction, RuleError } from '@/types/effectors';

const route = useRoute();
const router = useRouter();
const toast = useToast();

const ruleId = computed(() =>
  typeof route.params.id === 'string' ? route.params.id : undefined,
);
const isEdit = computed(() => !!ruleId.value);

const { sources } = useRuleSources();
const { getRule, createRule, updateRule } = useRules();

const form = ref<RuleFormModel>(emptyRuleForm());
const actions = ref<RuleActionDraft[]>([]);
const fieldErrors = shallowRef<FieldErrors>({});
const warnings = shallowRef<string[]>([]);
const message = ref<string>();
const saving = ref(false);
const loadFailed = ref(false);

const cancelRoute = computed(() =>
  ruleId.value
    ? { name: 'admin-rule-detail', params: { id: ruleId.value } }
    : { name: 'admin-rules' },
);

const canSave = computed(
  () =>
    !!form.value.name.trim() &&
    !!form.value.when.trim() &&
    isDuration(form.value.for),
);

// Warnings the trigger field doesn't show itself.
const unscopedWarnings = computed(() =>
  warnings.value.filter((w) => !w.startsWith('trigger.when: ')),
);

const ruleErrors = shallowRef<RuleError[]>([]);
const savedActions = shallowRef<RuleAction[]>([]);

function applyRule(rule: Rule) {
  form.value = ruleFormFrom(rule);
  actions.value = rule.actions.map(draftFromAction);
  ruleErrors.value = rule.errors ?? [];
  savedActions.value = rule.actions;
}

// The preview evaluates the rule as written, with every action listed.
function previewInput() {
  return ruleInputFrom(form.value, actions.value);
}

function onPreviewErrors(errors: FieldErrors) {
  fieldErrors.value = errors;
  message.value = Object.keys(errors).length
    ? 'The rule has errors; see the fields below.'
    : undefined;
}

onMounted(async () => {
  if (ruleId.value) {
    try {
      const rule = await getRule(ruleId.value);
      if (rule) applyRule(rule);
      else loadFailed.value = true;
    } catch {
      loadFailed.value = true;
    }
  }
});

function showWarnings(list: string[] | undefined) {
  warnings.value = list ?? [];
}

async function save() {
  saving.value = true;
  fieldErrors.value = {};
  message.value = undefined;
  try {
    if (ruleId.value) {
      const rule = await updateRule(ruleId.value, ruleInputFrom(form.value));
      showWarnings(rule?.warnings);
      toast.add({
        severity: 'success',
        summary: 'Rule saved',
        detail: `"${form.value.name}" was saved.`,
        life: 3000,
      });
      if (!rule?.warnings?.length) {
        await router.push({
          name: 'admin-rule-detail',
          params: { id: ruleId.value },
        });
      }
    } else {
      const rule = await createRule(ruleInputFrom(form.value, actions.value));
      toast.add({
        severity: 'success',
        summary: 'Rule created',
        detail: rule?.warnings?.length
          ? `Created with warnings: ${rule.warnings.join('; ')}`
          : `"${form.value.name}" was created.`,
        life: rule?.warnings?.length ? 8000 : 3000,
      });
      if (rule) {
        await router.push({
          name: 'admin-rule-detail',
          params: { id: rule.id },
        });
      }
    }
  } catch (error) {
    const fields = fieldErrorsOf(error);
    if (fields) {
      fieldErrors.value = fields;
      message.value = 'The rule has errors; see the fields below.';
    } else {
      message.value = errorMessage(error, 'Failed to save the rule.');
    }
  } finally {
    saving.value = false;
  }
}
</script>
