<template>
  <Dialog
    v-model:visible="visible"
    modal
    :header="isNew ? 'Add action' : 'Edit action'"
    class="w-full max-w-3xl"
  >
    <form class="space-y-6 p-1" @submit.prevent="save">
      <RuleActionForm
        v-model="draft"
        :effector-actions="effectorActions"
        :source="source"
        :rule-kind="ruleKind"
        :errors="errors"
        :disabled="saving"
      />
      <p v-if="message" class="text-sm text-red-500" data-test="action-message">
        {{ message }}
      </p>
      <div class="flex justify-end gap-2">
        <SecondaryButton type="button" @click="visible = false"
          >Cancel</SecondaryButton
        >
        <PrimaryButton
          type="submit"
          :disabled="saving || hasClientErrors"
          data-test="action-save"
        >
          {{ saving ? 'Saving...' : isNew ? 'Add' : 'Save' }}
        </PrimaryButton>
      </div>
    </form>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Dialog from '@/volt/Dialog.vue';
import PrimaryButton from '@/volt/PrimaryButton.vue';
import SecondaryButton from '@/volt/SecondaryButton.vue';
import RuleActionForm from './RuleActionForm.vue';
import { emptyActionDraft, type RuleActionDraft } from './drafts';
import { validateActionDraft } from './validate';
import type { EffectorAction, RuleKind, RuleSource } from '@/types/effectors';
import type { FieldErrors } from '@/composables/effectors';

const visible = defineModel<boolean>('visible', { required: true });

const props = withDefaults(
  defineProps<{
    /** The action being edited; undefined adds one. */
    action?: RuleActionDraft;
    effectorActions: EffectorAction[];
    source?: RuleSource;
    /** The rule's kind (see RuleActionForm). */
    ruleKind?: RuleKind;
    errors?: FieldErrors;
    message?: string;
    saving?: boolean;
  }>(),
  {
    action: undefined,
    source: undefined,
    ruleKind: undefined,
    errors: () => ({}),
    message: undefined,
    saving: false,
  },
);

const emit = defineEmits<{ save: [draft: RuleActionDraft] }>();

const draft = ref<RuleActionDraft>(emptyActionDraft());
const isNew = computed(() => !props.action);

const hasClientErrors = computed(() => {
  const selected = props.effectorActions.find(
    (a) => a.agent === draft.value.agent && a.name === draft.value.action,
  );
  return Object.keys(validateActionDraft(draft.value, selected)).length > 0;
});

watch(
  visible,
  (open) => {
    if (open) draft.value = { ...(props.action ?? emptyActionDraft()) };
  },
  { immediate: true },
);

function save() {
  if (hasClientErrors.value) return;
  emit('save', { ...draft.value });
}
</script>
