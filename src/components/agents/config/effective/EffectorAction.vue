<template>
  <section
    class="rounded-md border border-ccf-200 p-3 dark:border-slate-700"
    :class="{ 'opacity-60': removed }"
    :data-test="`effector-action-${action}`"
  >
    <header class="mb-2 flex flex-wrap items-center gap-2">
      <h6 class="font-mono text-sm font-semibold">{{ action }}</h6>
      <ProvenanceBadge :provenance="field()" />
      <span
        v-if="removed"
        class="text-xs text-red-600 dark:text-red-400"
        data-test="action-removed"
        >Removed by overlay</span
      >
      <ConfigPill
        v-if="pendingRemoval"
        severity="danger"
        data-test="action-pending-removal"
        >pending: removal</ConfigPill
      >
      <template v-if="canManage">
        <TertiaryButton
          v-if="pendingRemoval || removed"
          size="small"
          data-test="action-undo-removal"
          @click="undo"
          >{{ removed ? 'Restore' : 'Undo removal' }}</TertiaryButton
        >
        <span
          v-else
          v-tooltip.top="{ value: removeBlocked, disabled: !removeBlocked }"
        >
          <TertiaryButton
            size="small"
            :disabled="!!removeBlocked"
            data-test="remove-action"
            @click="ws!.draft.makeAbsent(a())"
            >Remove</TertiaryButton
          >
        </span>
      </template>
    </header>
    <div class="grid grid-cols-1 gap-x-6 gap-y-2 text-sm md:grid-cols-2">
      <div class="md:col-span-2">
        <EditableField :ptr="a('description')" label="description">
          <template #label><span :class="LABEL">Description</span></template>
          <span>{{ doc.description || '—' }}</span>
          <ProvenanceBadge
            v-if="changed('description')"
            :provenance="field('description')"
          />
        </EditableField>
      </div>
      <EditableField :ptr="a('effect')" label="effect">
        <template #label><span :class="LABEL">Effect</span></template>
        <span class="font-mono text-xs">{{ doc.effect || '—' }}</span>
        <ProvenanceBadge
          v-if="changed('effect')"
          :provenance="field('effect')"
        />
      </EditableField>
      <EditableField
        :ptr="a('publish_targets')"
        label="publish targets"
        kind="custom"
        :locked="publishLocked"
      >
        <template #label><span :class="LABEL">Publish targets</span></template>
        <span>{{ doc.publish_targets ? 'yes' : 'no' }}</span>
        <ProvenanceBadge
          v-if="changed('publish_targets')"
          :provenance="field('publish_targets')"
        />
        <template #editor="{ done }">
          <span class="flex flex-wrap gap-2">
            <SecondaryButton
              v-if="draftValue('publish_targets') === true"
              size="small"
              data-test="publish-off"
              @click="setAndClose('publish_targets', false, done)"
              >Stop publishing targets</SecondaryButton
            >
            <SecondaryButton
              v-if="has(a('publish_targets'))"
              size="small"
              data-test="publish-file-value"
              @click="unsetAndClose('publish_targets', done)"
              >Use file value</SecondaryButton
            >
          </span>
        </template>
      </EditableField>
      <EditableField
        v-for="t in TARGET_LISTS"
        :key="t.key"
        :ptr="a('targets', t.key)"
        :label="`targets ${t.key}`"
        kind="custom"
        :show-pending-value="false"
        :locked="t.key === 'include' ? includeLocked : ''"
      >
        <template #label
          ><span :class="LABEL">{{ t.label }}</span></template
        >
        <Chips :items="doc.targets?.[t.key] ?? []" />
        <ProvenanceBadge
          v-if="changed('targets', t.key)"
          :provenance="field('targets', t.key)"
        />
        <template #editor>
          <StringListEditor
            v-if="t.key === 'include'"
            :ptr="a('targets', 'include')"
            label="Include"
            removable
            :min-entries="1"
            :min-reason="LAST_INCLUDE"
          />
          <StringListEditor
            v-else
            :ptr="a('targets', 'exclude')"
            label="Exclude"
            addable
            placeholder="target pattern"
          />
        </template>
      </EditableField>
      <EditableField
        :ptr="a('rule_kinds')"
        label="rule kinds"
        kind="custom"
        :show-pending-value="false"
        :locked="ruleKindsLocked"
      >
        <template #label><span :class="LABEL">Rule kinds</span></template>
        <Chips :items="doc.rule_kinds ?? []" empty="all the plugin supports" />
        <ProvenanceBadge
          v-if="changed('rule_kinds')"
          :provenance="field('rule_kinds')"
        />
        <template #editor>
          <StringListEditor
            :ptr="a('rule_kinds')"
            label="Rule kinds"
            removable
            :min-entries="1"
            :min-reason="LAST_RULE_KIND"
          />
        </template>
      </EditableField>
      <EditableField
        v-for="s in SCALARS"
        :key="s.key"
        :ptr="a(s.key)"
        :label="s.key.replace('_', ' ')"
        :kind="s.kind"
      >
        <template #label
          ><span :class="LABEL">{{ s.label }}</span></template
        >
        <span class="font-mono text-xs">{{ doc[s.key] || s.empty }}</span>
        <ProvenanceBadge v-if="changed(s.key)" :provenance="field(s.key)" />
      </EditableField>
      <div class="md:col-span-2">
        <EditableField
          :ptr="a('params', 'locked')"
          label="locked params"
          kind="custom"
          :show-pending-value="false"
        >
          <template #label><span :class="LABEL">Locked params</span></template>
          <Chips :items="doc.params?.locked ?? []" />
          <ProvenanceBadge
            v-if="changed('params', 'locked')"
            :provenance="field('params', 'locked')"
          />
          <template #editor>
            <StringListEditor
              :ptr="a('params', 'locked')"
              label="Locked params"
              removable
              addable
              placeholder="dotted parameter path, or *"
            />
          </template>
        </EditableField>
      </div>
      <div
        v-for="m in MAPS"
        :key="m.label"
        class="md:col-span-2"
        :data-test="`action-${m.label}`"
      >
        <span :class="LABEL">{{ m.title }} ({{ mapOf(m.path).length }})</span>
        <ActionMapRows
          :ptr="a(...m.path)"
          :label="m.label"
          :value="mapValue(m.path)"
          :base="base"
          :overlay="overlay"
        />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
// One effector action on the Effective view (effector_classify.go): every field with its
// provenance, and only the edits that narrow what the action does (or are data-only / need
// apply_all). Widening edits get no control: `effect` is a forbidden pointer, and include,
// rule_kinds and publish_targets lock when only a widening change is left.
import { computed, defineComponent, h, type PropType } from 'vue';
import SecondaryButton from '@/volt/SecondaryButton.vue';
import TertiaryButton from '@/volt/TertiaryButton.vue';
import { TOOLTIPS } from '@/config/tooltips';
import type { ActionDoc } from '@/types/agent-config';
import { getAt, hasAt, pointer } from '@/utils/agent-config/json-pointer';
import { getOwn, isPlainObject } from '@/utils/agent-config/merge-patch';
import { provenanceOf } from '@/utils/agent-config/provenance';
import { accessTooltip } from '@/utils/agent-config/field-access';
import { useWorkspace } from '@/composables/agent-config/useConfigWorkspace';
import ProvenanceBadge from '../ProvenanceBadge.vue';
import ConfigPill from '../ConfigPill.vue';
import EditableField from './EditableField.vue';
import StringListEditor from './StringListEditor.vue';
import ActionMapRows from './ActionMapRows.vue';
import type { ScalarKind } from './scalar';

const props = defineProps<{
  plugin: string;
  action: string;
  /** The effective action, or the file's when the overlay removed it. */
  doc: ActionDoc;
  base: unknown;
  overlay: unknown;
  removed?: boolean;
  /** The plugin's only action in the draft: removing it would leave none. */
  last?: boolean;
}>();

const LABEL = 'text-gray-500 dark:text-slate-400';
const LAST_INCLUDE = TOOLTIPS['agents.config.effector.lastInclude'];
const LAST_RULE_KIND = TOOLTIPS['agents.config.effector.lastRuleKind'];

const TARGET_LISTS = [
  { key: 'include', label: 'Include targets' },
  { key: 'exclude', label: 'Exclude targets' },
] as const;
const SCALARS: {
  key: 'on_clear' | 'on_stale' | 'targets_refresh';
  label: string;
  kind: ScalarKind;
  empty: string;
}[] = [
  {
    key: 'on_clear',
    label: 'On clear',
    kind: 'on_clear',
    empty: "plugin's default",
  },
  { key: 'on_stale', label: 'On stale', kind: 'on_stale', empty: 'default' },
  {
    key: 'targets_refresh',
    label: 'Targets refresh',
    kind: 'duration',
    empty: 'default',
  },
];
const MAPS = [
  { label: 'config', title: 'Config', path: ['config'] },
  { label: 'defaults', title: 'Param defaults', path: ['params', 'defaults'] },
] as const;

/** Inline chips of a string list. */
const Chips = defineComponent({
  props: {
    items: { type: Array as PropType<readonly string[]>, required: true },
    empty: { type: String, default: 'none' },
  },
  setup(p) {
    return () =>
      h(
        'span',
        { class: 'flex flex-wrap gap-1' },
        p.items.length
          ? p.items.map((i) =>
              h(
                'span',
                {
                  key: i,
                  class:
                    'rounded bg-slate-200 px-1.5 font-mono text-xs break-all dark:bg-slate-700',
                },
                i,
              ),
            )
          : [h('span', { class: LABEL }, p.empty)],
      );
  },
});

const ws = useWorkspace();

function a(...rest: string[]): string {
  return pointer('plugins', props.plugin, 'actions', props.action, ...rest);
}
function field(...rest: string[]) {
  return provenanceOf(a(...rest), props.base ?? {}, props.overlay ?? {});
}
function changed(...rest: string[]): boolean {
  return field(...rest) !== 'file';
}
function mapValue(path: readonly string[]): Record<string, unknown> {
  const v = getAt(props.doc, pointer(...path));
  return isPlainObject(v) ? v : {};
}
function mapOf(path: readonly string[]): string[] {
  return Object.keys(mapValue(path));
}

// ---- Draft state (placeholder base + pending overlay) ----
function draftValue(...rest: string[]): unknown {
  return ws ? getAt(ws.draft.effectiveDraft.value, a(...rest)) : undefined;
}
function has(ptr: string): boolean {
  return !!ws && hasAt(ws.draft.overlay.value, ptr);
}
function setAndClose(key: string, v: unknown, done: () => void) {
  ws?.draft.set(a(key), v);
  done();
}
function unsetAndClose(key: string, done: () => void) {
  ws?.draft.unset(a(key));
  done();
}
/**
 * Entries of a draft list that can still shrink; a pending change keeps its editor open (to
 * reset it) even once only one entry is left.
 */
function shrinkable(...rest: string[]): number {
  if (ws?.draft.pendingAt(a(...rest))) return Infinity;
  const v = draftValue(...rest);
  return Array.isArray(v) ? v.length : 0;
}

/** Only turning it off narrows; on (from off) is forbidden. */
const publishLocked = computed(() =>
  draftValue('publish_targets') === true || has(a('publish_targets'))
    ? ''
    : TOOLTIPS['agents.config.effector.publishOff'],
);
/** Adding an include pattern is forbidden, and at least one must stay (validate.go). */
const includeLocked = computed(() =>
  shrinkable('targets', 'include') > 1 ? '' : LAST_INCLUDE,
);
/** Removing the last kind clears the list (every kind): widening. */
const ruleKindsLocked = computed(() => {
  const n = shrinkable('rule_kinds');
  if (n > 1) return '';
  return n ? LAST_RULE_KIND : TOOLTIPS['agents.config.effector.ruleKindsAll'];
});

// ---- Removal (actions.<a>: null, reduces scope) ----
const canManage = computed(
  () => !!ws && ws.ready.value && ws.canConfigure.value,
);
const pendingRemoval = computed(() => {
  if (!ws || props.removed) return false;
  const actions = getAt(
    ws.draft.effectiveDraft.value,
    pointer('plugins', props.plugin, 'actions'),
  );
  return (
    ws.draft.pendingAt(a()) &&
    !(isPlainObject(actions) && getOwn(actions, props.action))
  );
});
const removeBlocked = computed(() => {
  if (!ws) return '';
  if (ws.basesBlockedReason.value) return ws.basesBlockedReason.value;
  if (props.last) return TOOLTIPS['agents.config.effector.lastAction'];
  return ws.canEditPointer(a()) ? '' : accessTooltip(ws.accessAt(a()));
});
function undo() {
  if (!ws) return;
  if (props.removed && !ws.draft.pendingAt(a())) ws.draft.unset(a());
  else ws.draft.revertPointer(a());
}
</script>
