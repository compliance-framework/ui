<template>
  <PageHeader>{{ isEdit ? 'Edit effect' : 'New effect' }}</PageHeader>
  <PageSubHeader>
    A trigger (when) and actions (do). Instances are created per action and
    target.
  </PageSubHeader>

  <div class="mt-6 space-y-6">
    <p v-if="loadFailed" class="text-red-500">Error loading the effect.</p>
    <template v-else>
      <Message
        v-if="bannerMessage"
        severity="error"
        variant="outlined"
        data-test="rule-message"
      >
        {{ bannerMessage }}
        <!-- Errors no field on the page shows (description, enabled, trigger, ...). -->
        <ul
          v-if="otherErrors.length"
          class="mt-1"
          data-test="rule-other-errors"
        >
          <li v-for="[key, msg] in otherErrors" :key="key">
            {{ key }}: {{ msg }}
          </li>
        </ul>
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
        <p class="text-sm text-gray-500 dark:text-slate-400 mb-4">
          <template v-if="isEdit">
            Each change to an action is saved on its own; unchanged actions keep
            their instances.
          </template>
          <template v-else> Actions are saved with the effect. </template>
        </p>
        <RuleActionList
          :actions="actions"
          editable
          :keep-last="isEdit"
          :effector-actions="effectorActions"
          :disabled="saving"
          :errors="fieldErrors"
          @add="openAction()"
          @edit="openAction"
          @remove="removeAction"
        />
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
          {{ saving ? 'Saving...' : isEdit ? 'Save effect' : 'Create effect' }}
        </PrimaryButton>
      </div>
    </template>
  </div>

  <RuleActionDialog
    v-model:visible="actionDialog"
    :action="editingIndex === undefined ? undefined : actions[editingIndex]"
    :effector-actions="effectorActions"
    :source="selectedSource"
    :rule-kind="ruleKind"
    :errors="actionErrors"
    :message="actionMessage"
    :saving="actionSaving"
    @save="saveAction"
  />
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useConfirm } from 'primevue/useconfirm';
import { useToast } from 'primevue/usetoast';
import Message from '@/volt/Message.vue';
import PrimaryButton from '@/volt/PrimaryButton.vue';
import PageHeader from '@/components/PageHeader.vue';
import PageSubHeader from '@/components/PageSubHeader.vue';
import PageCard from '@/components/PageCard.vue';
import RouterLinkButton from '@/components/RouterLinkButton.vue';
import RuleForm from '@/components/effectors/RuleForm.vue';
import RuleActionList from '@/components/effectors/RuleActionList.vue';
import RuleActionDialog from '@/components/effectors/RuleActionDialog.vue';
import RulePreview from '@/components/effectors/RulePreview.vue';
import RuleErrors from '@/components/effectors/RuleErrors.vue';
import {
  actionInputFrom,
  draftFromAction,
  emptyRuleForm,
  isDuration,
  ruleFormFrom,
  ruleInputFrom,
  type RuleActionDraft,
  type RuleFormModel,
} from '@/components/effectors/drafts';
import {
  actionIndexOf,
  errorMessage,
  fieldErrorsOf,
  scopedFieldErrors,
  useEffectorActions,
  useRuleActions,
  useRules,
  useRuleSources,
  withoutActionErrors,
  withoutFieldErrors,
  type FieldErrors,
} from '@/composables/effectors';
import type {
  EffectorAction,
  Rule,
  RuleAction,
  RuleError,
  RuleKind,
} from '@/types/effectors';

const route = useRoute();
const router = useRouter();
const toast = useToast();
const confirm = useConfirm();

const ruleId = computed(() =>
  typeof route.params.id === 'string' ? route.params.id : undefined,
);
const isEdit = computed(() => !!ruleId.value);

const { sources, sourceByName } = useRuleSources();
const { getRule, createRule, updateRule } = useRules();
const { createAction, updateAction, deleteAction } = useRuleActions();
const { listEffectorActions } = useEffectorActions();

const form = ref<RuleFormModel>(emptyRuleForm());
const actions = ref<RuleActionDraft[]>([]);
const effectorActions = shallowRef<EffectorAction[]>([]);
const fieldErrors = shallowRef<FieldErrors>({});
const warnings = shallowRef<string[]>([]);
const message = ref<string>();
const saving = ref(false);
const loadFailed = ref(false);

const selectedSource = computed(() => sourceByName(form.value.source));
// The editor writes state rules (`when`) only, in phase 1.
const ruleKind: RuleKind = 'state';

const cancelRoute = computed(() =>
  ruleId.value
    ? { name: 'admin-effect-detail', params: { id: ruleId.value } }
    : { name: 'admin-effects' },
);

// A new effect is created with its actions, and needs at least one (the API refuses it
// otherwise); a saved effect keeps its last action (see RuleActionList's keepLast).
const canSave = computed(
  () =>
    !!form.value.name.trim() &&
    !!form.value.when.trim() &&
    isDuration(form.value.for) &&
    (isEdit.value || actions.value.length > 0),
);

// ── Server errors ────────────────────────────────────────────────────────────────────
// `fieldErrors` holds the last save's (or preview's) field errors. Editing a field drops
// its error, so the field's own checks show again; the banner goes once none is left.

/** The server error keys each trigger field answers to. */
const FORM_ERROR_KEYS: Record<keyof RuleFormModel, string[]> = {
  name: ['name'],
  description: ['description'],
  enabled: ['enabled'],
  source: ['trigger.source', 'trigger'],
  when: ['trigger.when', 'trigger'],
  for: ['trigger.for', 'trigger'],
};

watch(form, (next, prev) => {
  const keys = (Object.keys(FORM_ERROR_KEYS) as (keyof RuleFormModel)[])
    .filter((k) => next[k] !== prev[k])
    .flatMap((k) => FORM_ERROR_KEYS[k]);
  fieldErrors.value = withoutFieldErrors(fieldErrors.value, keys);
});

/** Keys a field on this page shows: the trigger fields, and every action's on its row. */
function hasFieldHome(key: string): boolean {
  return (
    ['name', 'trigger.source', 'trigger.when', 'trigger.for'].includes(key) ||
    key === 'actions' ||
    key.startsWith('actions[')
  );
}

const otherErrors = computed(() =>
  Object.entries(fieldErrors.value).filter(([k]) => !hasFieldHome(k)),
);

const bannerMessage = computed(
  () =>
    message.value ??
    (Object.keys(fieldErrors.value).length
      ? 'The effect has errors; see the fields below.'
      : undefined),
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

/** Whether a preview can report `key`: it validates only the trigger and the actions. */
function previewReports(key: string): boolean {
  return (
    key === 'trigger' ||
    key.startsWith('trigger.') ||
    actionIndexOf(key) !== undefined
  );
}

// Keys of the last save's errors that a preview can't report (`name`, `description`,
// `enabled`, the bare `actions`): a preview neither reports nor clears them; editing the
// field does.
const saveOnlyKeys = shallowRef<string[]>([]);

/** A preview that reached validation: its errors replace all but the save-only ones. */
function onPreviewErrors(errors: FieldErrors) {
  const kept = Object.entries(fieldErrors.value).filter(
    ([k]) => saveOnlyKeys.value.includes(k) && !(k in errors),
  );
  fieldErrors.value = { ...Object.fromEntries(kept), ...errors };
  message.value = undefined;
}

/** `errors` without action `index`'s own (`actions[index]…`) and the bare `actions`. */
function withoutActionAnswered(
  errors: FieldErrors,
  index: number | undefined,
): FieldErrors {
  return Object.fromEntries(
    Object.entries(errors).filter(
      ([k]) =>
        k !== 'actions' && (index === undefined || actionIndexOf(k) !== index),
    ),
  );
}

onMounted(async () => {
  try {
    effectorActions.value = await listEffectorActions({ kind: ruleKind });
  } catch (error) {
    // The editor still works (saved actions keep their values); say why the picker is empty.
    effectorActions.value = [];
    toast.add({
      severity: 'warn',
      summary: 'Effector actions unavailable',
      detail: errorMessage(error, 'Failed to load the effector actions.'),
      life: 6000,
    });
  }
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
  saveOnlyKeys.value = [];
  message.value = undefined;
  try {
    if (ruleId.value) {
      const rule = await updateRule(ruleId.value, ruleInputFrom(form.value));
      showWarnings(rule?.warnings);
      toast.add({
        severity: 'success',
        summary: 'Effect saved',
        detail: `"${form.value.name}" was saved.`,
        life: 3000,
      });
      if (!rule?.warnings?.length) {
        await router.push({
          name: 'admin-effect-detail',
          params: { id: ruleId.value },
        });
      }
    } else {
      const rule = await createRule(ruleInputFrom(form.value, actions.value));
      toast.add({
        severity: 'success',
        summary: 'Effect created',
        detail: rule?.warnings?.length
          ? `Created with warnings: ${rule.warnings.join('; ')}`
          : `"${form.value.name}" was created.`,
        life: rule?.warnings?.length ? 8000 : 3000,
      });
      if (rule) {
        await router.push({
          name: 'admin-effect-detail',
          params: { id: rule.id },
        });
      }
    }
  } catch (error) {
    const fields = fieldErrorsOf(error);
    if (fields) {
      fieldErrors.value = fields;
      saveOnlyKeys.value = Object.keys(fields).filter(
        (k) => !previewReports(k),
      );
    } else {
      message.value = errorMessage(error, 'Failed to save the effect.');
    }
  } finally {
    saving.value = false;
  }
}

// ── Actions ──────────────────────────────────────────────────────────────────────────

const actionDialog = ref(false);
const editingIndex = ref<number>();
const actionErrors = shallowRef<FieldErrors>({});
const actionMessage = ref<string>();
const actionSaving = ref(false);

function openAction(index?: number) {
  editingIndex.value = index;
  // A new rule's actions are saved with it: show the create's errors for this one.
  actionErrors.value =
    !ruleId.value && index !== undefined
      ? scopedFieldErrors(fieldErrors.value, `actions[${index}].`)
      : {};
  actionMessage.value = undefined;
  actionDialog.value = true;
}

async function saveAction(draft: RuleActionDraft) {
  const index = editingIndex.value;
  if (!ruleId.value) {
    // A new rule: actions are drafts, sent with the rule.
    if (index === undefined) actions.value = [...actions.value, draft];
    else actions.value = actions.value.map((a, i) => (i === index ? draft : a));
    // This action's errors are answered by the edit; a bare `actions` error ("at least one
    // action") by having one.
    fieldErrors.value = withoutActionAnswered(fieldErrors.value, index);
    actionDialog.value = false;
    return;
  }
  actionSaving.value = true;
  actionErrors.value = {};
  actionMessage.value = undefined;
  try {
    const input = actionInputFrom(draft);
    const saved = draft.id
      ? await updateAction(ruleId.value, draft.id, input)
      : await createAction(ruleId.value, input);
    if (saved) {
      const next = draftFromAction(saved);
      // Saved as written: the preview's errors for this action no longer apply.
      fieldErrors.value = withoutActionAnswered(fieldErrors.value, index);
      actions.value =
        index === undefined
          ? [...actions.value, next]
          : actions.value.map((a, i) => (i === index ? next : a));
      if (saved.warnings?.length) {
        toast.add({
          severity: 'warn',
          summary: 'Action saved with warnings',
          detail: saved.warnings.join('; '),
          life: 8000,
        });
      }
    }
    actionDialog.value = false;
  } catch (error) {
    const fields = fieldErrorsOf(error);
    if (fields) actionErrors.value = fields;
    else
      actionMessage.value = errorMessage(error, 'Failed to save the action.');
  } finally {
    actionSaving.value = false;
  }
}

function removeAction(index: number) {
  const draft = actions.value[index];
  if (!ruleId.value || !draft?.id) {
    actions.value = actions.value.filter((_, i) => i !== index);
    // `actions[i]` errors are positional: the removed row's go, the later rows' move up.
    fieldErrors.value = withoutActionErrors(fieldErrors.value, index);
    return;
  }
  const id = ruleId.value;
  const actionId = draft.id;
  confirm.require({
    header: 'Remove action',
    message: `Remove ${draft.agentName || draft.agent} / ${draft.action}? Its instances are cleared.`,
    rejectProps: { label: 'Cancel', severity: 'secondary', outlined: true },
    acceptProps: { label: 'Remove', severity: 'danger' },
    accept: async () => {
      try {
        await deleteAction(id, actionId);
        const at = actions.value.findIndex((a) => a.id === actionId);
        if (at < 0) return;
        actions.value = actions.value.filter((_, i) => i !== at);
        fieldErrors.value = withoutActionErrors(fieldErrors.value, at);
      } catch (error) {
        toast.add({
          severity: 'error',
          summary: 'Remove failed',
          detail: errorMessage(error, 'Failed to remove the action.'),
          life: 4000,
        });
      }
    },
  });
}
</script>
