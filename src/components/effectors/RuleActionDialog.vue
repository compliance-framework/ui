<template>
  <Dialog
    :visible="visible"
    modal
    :header="isNew ? 'Add action' : 'Edit action'"
    class="w-full max-w-3xl"
    :close-on-escape="false"
    :theme="focusableRoot"
    data-test="action-dialog"
    @update:visible="(v: boolean) => (v ? (visible = true) : requestClose())"
    @keydown="onKeydown"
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
import { useConfirm } from 'primevue/useconfirm';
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
/** The draft as the dialog opened, to tell whether there is anything to lose. */
const openedWith = ref('');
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
    if (!open) return;
    draft.value = { ...(props.action ?? emptyActionDraft()) };
    openedWith.value = JSON.stringify(draft.value);
  },
  { immediate: true },
);

const confirm = useConfirm();

// Escape (also from a CEL editor, where it leaves the field like in any input) and the ×
// close the dialog, after confirming when the draft was changed. Cancel discards directly.
// The Dialog's own closeOnEscape listens on the document, where a confirm's Escape would
// reach it too, so Escape is handled here, on the dialog. Its root is focusable so a click
// on non-focusable content (header, label text, padding) keeps focus inside it.
const focusableRoot = { root: { tabindex: '-1' } };

function requestClose() {
  if (JSON.stringify(draft.value) === openedWith.value) {
    visible.value = false;
    return;
  }
  confirm.require({
    header: 'Discard action changes?',
    message:
      'Your changes to this action have not been saved and will be lost.',
    rejectProps: {
      label: 'Keep editing',
      severity: 'secondary',
      outlined: true,
    },
    acceptProps: { label: 'Discard', severity: 'danger' },
    accept: () => {
      visible.value = false;
    },
  });
}

function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.isComposing) return;
  event.preventDefault();
  requestClose();
}

function save() {
  if (hasClientErrors.value) return;
  emit('save', { ...draft.value });
}
</script>
