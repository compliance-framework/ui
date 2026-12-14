<template>
  <div v-if="keys.length" class="mt-1 space-y-1 pl-3">
    <EditableField
      v-for="k in keys"
      :key="k"
      :ptr="pointerOf(k)"
      :label="`${label} ${k}`"
      :kind="typeof value[k] === 'string' ? 'text' : 'custom'"
      removable
    >
      <template #label
        ><span class="font-mono text-xs text-gray-500 dark:text-slate-400">{{
          k
        }}</span></template
      >
      <span class="font-mono text-xs break-all">{{ display(value[k]) }}</span>
      <ProvenanceBadge
        v-if="provenance(k) !== 'file'"
        :provenance="provenance(k)"
      />
      <template #editor="{ done }">
        <p class="mb-2 text-xs text-gray-500 dark:text-slate-400">
          Not a string: change it in the raw overlay, or remove the key.
        </p>
        <SecondaryButton
          size="small"
          data-test="remove-key"
          @click="removeKey(k, done)"
          >Remove</SecondaryButton
        >
      </template>
    </EditableField>
  </div>
</template>

<script setup lang="ts">
// The keys of a free-form effector map (an action's `config` or `params.defaults`), one inline
// field each. String values get the scalar editor (change, or Remove); other values can only be
// removed here. Masked report values stay masked (R25).
import { computed } from 'vue';
import SecondaryButton from '@/volt/SecondaryButton.vue';
import { escapeToken } from '@/utils/agent-config/json-pointer';
import { provenanceOf } from '@/utils/agent-config/provenance';
import { useWorkspace } from '@/composables/agent-config/useConfigWorkspace';
import ProvenanceBadge from '../ProvenanceBadge.vue';
import EditableField from './EditableField.vue';

const props = defineProps<{
  /** Pointer of the map. */
  ptr: string;
  label: string;
  value: Record<string, unknown>;
  base: unknown;
  overlay: unknown;
}>();

const ws = useWorkspace();

const keys = computed(() => Object.keys(props.value).sort());

function pointerOf(k: string): string {
  return `${props.ptr}/${escapeToken(k)}`;
}

function provenance(k: string) {
  return provenanceOf(pointerOf(k), props.base ?? {}, props.overlay ?? {});
}

function display(v: unknown): string {
  if (v === undefined || v === null) return '—';
  return typeof v === 'string' ? v : JSON.stringify(v);
}

function removeKey(k: string, done: () => void) {
  ws?.draft.makeAbsent(pointerOf(k));
  done();
}
</script>
