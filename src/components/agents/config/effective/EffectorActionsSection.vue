<template>
  <div class="space-y-3" :data-test="`effector-${plugin}`">
    <div class="grid grid-cols-1 gap-x-6 gap-y-2 text-sm md:grid-cols-2">
      <EditableField :ptr="p('type')" label="type">
        <template #label
          ><span class="text-gray-500 dark:text-slate-400">Type</span></template
        >
        <span class="font-mono text-xs">{{ doc.type }}</span>
      </EditableField>
      <template v-for="f in TIMINGS" :key="f.key">
        <EditableField
          v-if="isSet(doc[f.key])"
          :ptr="p(f.key)"
          :label="f.label"
          :kind="f.kind"
        >
          <template #label
            ><span class="text-gray-500 dark:text-slate-400">{{
              f.label
            }}</span></template
          >
          <span class="font-mono text-xs">{{ doc[f.key] }}</span>
          <ProvenanceBadge
            v-if="provenance(p(f.key)) !== 'file'"
            :provenance="provenance(p(f.key))"
          />
        </EditableField>
      </template>
    </div>
    <div>
      <h5 class="mb-2 text-sm font-semibold text-gray-900 dark:text-slate-200">
        Actions ({{ actions.length }})
      </h5>
      <p
        v-if="!actions.length"
        class="text-sm text-gray-500 dark:text-slate-400"
      >
        No actions.
      </p>
      <div class="space-y-2">
        <EffectorAction
          v-for="act in actions"
          :key="act.name"
          :plugin="plugin"
          :action="act.name"
          :doc="act.doc"
          :removed="act.removed"
          :last="draftActionCount <= 1"
          :base="base"
          :overlay="overlay"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// The effector part of a plugin on the Effective view: its type, the plugin-level timings set
// for it, and its actions (EffectorAction), including the ones the applied overlay removed
// (greyed, from the file). Adding an action widens the effector, so there is no control for it.
import { computed } from 'vue';
import type {
  ActionDoc,
  ConfigDoc,
  OverlayDoc,
  PluginDoc,
} from '@/types/agent-config';
import { getAt, pointer } from '@/utils/agent-config/json-pointer';
import { isPlainObject } from '@/utils/agent-config/merge-patch';
import { provenanceOf } from '@/utils/agent-config/provenance';
import { useWorkspace } from '@/composables/agent-config/useConfigWorkspace';
import ProvenanceBadge from '../ProvenanceBadge.vue';
import EditableField from './EditableField.vue';
import EffectorAction from './EffectorAction.vue';
import type { ScalarKind } from './scalar';

const props = defineProps<{
  plugin: string;
  /** The effective plugin (or the file's when the overlay removed it). */
  doc: PluginDoc;
  base: ConfigDoc | null;
  overlay: OverlayDoc | null;
}>();

type TimingKey =
  | 'reconcile_interval'
  | 'targets_refresh'
  | 'apply_timeout'
  | 'reconcile_timeout'
  | 'max_concurrency'
  | 'on_stale';
const TIMINGS: { key: TimingKey; label: string; kind: ScalarKind }[] = [
  { key: 'reconcile_interval', label: 'Reconcile interval', kind: 'duration' },
  { key: 'targets_refresh', label: 'Targets refresh', kind: 'duration' },
  { key: 'apply_timeout', label: 'Apply timeout', kind: 'duration' },
  { key: 'reconcile_timeout', label: 'Reconcile timeout', kind: 'duration' },
  { key: 'max_concurrency', label: 'Max concurrency', kind: 'count' },
  { key: 'on_stale', label: 'On stale', kind: 'on_stale' },
];

const ws = useWorkspace();

function p(...rest: string[]): string {
  return pointer('plugins', props.plugin, ...rest);
}
function provenance(ptr: string) {
  return provenanceOf(ptr, props.base ?? {}, props.overlay ?? {});
}
function isSet(v: unknown): boolean {
  return v !== undefined && v !== null && v !== '' && v !== 0;
}

function actionsOf(doc: unknown): Record<string, ActionDoc> {
  const v = isPlainObject(doc) ? doc.actions : undefined;
  if (!isPlainObject(v)) return {};
  return Object.fromEntries(
    Object.entries(v).filter(([, a]) => isPlainObject(a)),
  ) as Record<string, ActionDoc>;
}

/** The effective actions, plus the file's actions the applied overlay removed. */
const actions = computed(() => {
  const eff = actionsOf(props.doc);
  const file = actionsOf(props.base?.plugins?.[props.plugin]);
  const out = Object.entries(eff).map(([name, doc]) => ({
    name,
    doc,
    removed: false,
  }));
  for (const [name, doc] of Object.entries(file)) {
    if (Object.prototype.hasOwnProperty.call(eff, name)) continue;
    if (provenance(p('actions', name)) !== 'removed-by-overlay') continue;
    out.push({ name, doc, removed: true });
  }
  return out.sort((x, y) => x.name.localeCompare(y.name));
});

/** Actions left in the draft (an effector plugin needs at least one). */
const draftActionCount = computed(() => {
  const d = ws ? getAt(ws.draft.effectiveDraft.value, p()) : props.doc;
  return Object.keys(actionsOf(d)).length;
});
</script>
