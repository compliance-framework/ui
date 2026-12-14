<template>
  <div class="space-y-1" :data-test="`list-editor-${ptr}`">
    <div class="flex items-center gap-2">
      <span
        class="text-xs font-medium tracking-wide text-gray-500 uppercase dark:text-slate-400"
        >{{ label }}</span
      >
      <span
        v-if="!has(ptr)"
        class="text-[0.7rem] text-gray-400 dark:text-slate-500"
        >(file value)</span
      >
      <FieldHints :ptr="ptr" @reset="draft.unset(ptr)" />
    </div>
    <ul class="space-y-1">
      <li
        v-for="(entry, idx) in entries"
        :key="`${idx}-${entry}`"
        class="flex flex-wrap items-center gap-2 text-xs"
        :data-entry="entry"
      >
        <code class="min-w-0 font-mono break-all">{{ entry }}</code>
        <span
          v-if="removable"
          v-tooltip.top="{ value: removeBlocked, disabled: !removeBlocked }"
        >
          <button
            type="button"
            class="px-1 text-red-600 disabled:opacity-30 dark:text-red-400"
            :disabled="!!removeBlocked"
            :aria-label="`Remove ${entry}`"
            data-test="remove-entry"
            @click="removeAt(idx)"
          >
            <i class="pi pi-times text-[0.7rem]" />
          </button>
        </span>
      </li>
      <li
        v-if="!entries.length"
        class="text-xs text-gray-500 dark:text-slate-400"
      >
        None.
      </li>
    </ul>
    <form v-if="addable" class="flex items-center gap-2" @submit.prevent="add">
      <InputText
        v-model="newEntry"
        size="small"
        class="flex-1 font-mono"
        :placeholder="placeholder"
        :aria-label="`Add to ${label}`"
        data-test="new-entry"
      />
      <SecondaryButton
        size="small"
        type="submit"
        :disabled="!!addError || !newEntry.trim()"
        data-test="add-entry"
      >
        Add
      </SecondaryButton>
    </form>
    <p v-if="addError" class="text-xs text-red-600 dark:text-red-400">
      {{ addError }}
    </p>
    <FieldIssues :ptr="ptr" />
  </div>
</template>

<script setup lang="ts">
// Inline editor of a string list that an overlay may only change in one direction (effector
// targets, rule_kinds, params.locked; effector_classify.go): `removable` offers removing
// entries (down to `minEntries`), `addable` offers adding them. Arrays replace wholesale
// (RFC 7396), so every write sends the whole list.
import { computed, ref } from 'vue';
import InputText from '@/volt/InputText.vue';
import SecondaryButton from '@/volt/SecondaryButton.vue';
import FieldHints from '../editor/FieldHints.vue';
import FieldIssues from '../editor/FieldIssues.vue';
import { useEditor } from '../editor/useEditor';

const props = withDefaults(
  defineProps<{
    ptr: string;
    label: string;
    removable?: boolean;
    addable?: boolean;
    /** Removing stops at this many entries. */
    minEntries?: number;
    /** Why removing stops at `minEntries`. */
    minReason?: string;
    placeholder?: string;
  }>(),
  {
    removable: false,
    addable: false,
    minEntries: 0,
    minReason: '',
    placeholder: '',
  },
);

const { draft, has, effectiveValue } = useEditor();

const entries = computed<string[]>(() => {
  const v = effectiveValue(props.ptr);
  return Array.isArray(v) ? (v as string[]) : [];
});
const removeBlocked = computed(() =>
  entries.value.length <= props.minEntries ? props.minReason || ' ' : '',
);

const newEntry = ref('');
const addError = computed(() =>
  entries.value.includes(newEntry.value.trim()) ? 'Already in the list' : '',
);

function removeAt(idx: number) {
  if (removeBlocked.value) return;
  draft.set(
    props.ptr,
    entries.value.filter((_, i) => i !== idx),
  );
}

function add() {
  const e = newEntry.value.trim();
  if (!e || addError.value) return;
  draft.set(props.ptr, [...entries.value, e]);
  newEntry.value = '';
}
</script>
