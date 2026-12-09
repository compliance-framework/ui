<template>
  <section
    v-if="panels.length || setCount"
    class="rounded-md border border-ccf-300 dark:border-slate-700"
    data-test="params-form"
  >
    <button
      type="button"
      class="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm font-medium text-gray-900 dark:text-slate-200"
      :aria-expanded="open"
      data-test="params-toggle"
      @click="open = !open"
    >
      <span>
        <i
          :class="open ? 'pi pi-chevron-down' : 'pi pi-chevron-right'"
          class="mr-1 text-xs"
          aria-hidden="true"
        ></i>
        Customise ({{ setCount }} set)
        <span
          v-if="lockedAll"
          class="ml-1 text-xs font-normal text-amber-700 dark:text-amber-300"
          >· locked by the operator</span
        >
      </span>
      <span
        v-if="errorCount"
        class="text-xs font-normal text-red-500"
        data-test="params-error-count"
        >{{ errorCount }} error{{ errorCount === 1 ? '' : 's' }}</span
      >
    </button>

    <div
      v-if="open"
      class="space-y-4 border-t border-ccf-300 dark:border-slate-700 px-3 py-3"
      data-test="params-body"
    >
      <p class="text-xs text-gray-500 dark:text-slate-400">
        What the action does, within what its plugin declares. Fields you leave
        alone take the default shown; only the ones you change are saved with
        the effect.
      </p>
      <div
        v-for="panel in shownPanels"
        :key="panel.path || 'root'"
        :class="
          panel.transition
            ? 'rounded-md border border-ccf-300 dark:border-slate-700'
            : 'space-y-4'
        "
        :data-test="`params-panel-${panel.path || 'root'}`"
      >
        <template v-if="panel.transition">
          <button
            type="button"
            :class="[
              'flex w-full flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-3 py-2 text-left text-sm',
              canOpen(panel) ? '' : 'cursor-not-allowed opacity-60',
            ]"
            :aria-expanded="isPanelOpen(panel)"
            :aria-disabled="!canOpen(panel)"
            :title="`on.${panel.transition}`"
            :data-test="`params-panel-toggle-${panel.path}`"
            @click="togglePanel(panel)"
          >
            <span
              class="font-semibold text-gray-900 dark:text-slate-200"
              data-test="params-panel-title"
            >
              <i
                :class="
                  isPanelOpen(panel)
                    ? 'pi pi-chevron-down'
                    : 'pi pi-chevron-right'
                "
                class="mr-1 text-xs"
                aria-hidden="true"
              ></i>
              {{ panel.title }}
            </span>
            <span class="text-xs font-normal">
              <span
                class="text-gray-500 dark:text-slate-400"
                data-test="params-panel-summary"
                >{{ headerSummary(panel) }}</span
              >
              <span
                v-if="panelErrorCount(panel)"
                class="ml-2 text-red-500"
                data-test="params-panel-errors"
                >{{ panelErrorCount(panel) }} error{{
                  panelErrorCount(panel) === 1 ? '' : 's'
                }}</span
              >
            </span>
          </button>
        </template>
        <div v-else-if="panel.title || panel.description">
          <h4
            v-if="panel.title"
            class="text-sm font-semibold text-gray-900 dark:text-slate-200"
            data-test="params-panel-title"
          >
            {{ panel.title }}
          </h4>
          <p
            v-if="panel.description"
            class="text-xs text-gray-500 dark:text-slate-400"
          >
            {{ panel.description }}
          </p>
        </div>

        <div
          v-if="!panel.transition || isPanelOpen(panel)"
          :class="[
            'space-y-4',
            panel.transition
              ? 'border-t border-ccf-300 dark:border-slate-700 px-3 py-3'
              : '',
          ]"
          :data-test="`params-panel-body-${panel.path || 'root'}`"
        >
          <p
            v-if="panel.transition && panel.description"
            class="text-xs text-gray-500 dark:text-slate-400"
          >
            {{ panel.description }}
          </p>
          <p
            v-if="panel.transition && use(panel) !== 'active'"
            class="text-xs text-amber-700 dark:text-amber-300"
          >
            {{ note(panel) }}: these values aren't used. Reset them to remove
            them from the effect.
          </p>
          <template v-for="section in panel.sections" :key="section.path">
            <div
              v-if="section.title"
              :class="[
                'pt-2',
                section.depth > 1
                  ? 'ml-3 border-l-2 border-ccf-200 dark:border-slate-700 pl-3'
                  : '',
              ]"
              :data-test="`params-section-${section.path}`"
            >
              <h5
                class="text-sm font-semibold text-gray-900 dark:text-slate-200"
                data-test="params-section-title"
              >
                {{ section.title }}
              </h5>
              <p
                v-if="section.description"
                class="text-xs text-gray-500 dark:text-slate-400"
              >
                {{ section.description }}
              </p>
            </div>
            <div
              :class="[
                'grid grid-cols-1 gap-4',
                section.depth > 0
                  ? 'ml-3 border-l-2 border-ccf-200 dark:border-slate-700 pl-3'
                  : '',
              ]"
            >
              <template v-for="f in section.fields" :key="f.path">
                <EffectorParamField
                  v-if="isFieldShown(params, model, f)"
                  :path="f.path"
                  :field-key="f.key"
                  :schema="f.schema"
                  :value="getPath(model, f.path)"
                  :default-value="defaultFor(params, f.path)"
                  :locked="isLocked(params?.locked, f.path)"
                  :error="shownErrors[f.path]"
                  :disabled="disabled"
                  @set="(v) => set(f.path, v)"
                  @reset="reset(f.path)"
                />
              </template>
            </div>
          </template>
        </div>
      </div>
      <p
        v-for="(msg, path) in orphanErrors"
        :key="path"
        class="text-sm text-red-500"
        data-test="params-orphan-error"
      >
        {{ path }}: {{ msg }}
        <!-- A value the form has no field for can't be edited, only removed. -->
        <button
          v-if="!disabled && getPath(model, String(path)) !== undefined"
          type="button"
          class="ml-1 text-xs text-blue-600 hover:underline dark:text-blue-400"
          :data-test="`params-orphan-remove-${path}`"
          @click="reset(String(path))"
        >
          Remove
        </button>
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
// A form built from an effector action's parameter schema (action-parameters.md). It edits
// the rule action's `params`: only the values the user changes are kept, nested as the
// schema declares them; "Reset to default" removes a key. Locked fields show the operator's
// value read-only. Collapsed by default, it opens on its own when a field has an error.
//
// The top-level parameters are one panel; each `on.<transition>` is its own collapsible
// panel (closed unless it holds values or errors), with a summary of what's set in its
// header. Only the panels that can happen for the rule are shown: the repeat panels need the
// action's `repeat`, `on.occurred` an event rule, the others a state rule. A panel that
// can't happen but holds values stays visible, so they can be removed.
import { computed, ref, watch } from 'vue';
import type { EffectorActionParams, RuleKind } from '@/types/effectors';
import type { FieldErrors } from '@/composables/effectors';
import EffectorParamField from './EffectorParamField.vue';
import {
  checkParams,
  countSet,
  defaultFor,
  getPath,
  isFieldShown,
  isLocked,
  panelFields,
  panelNote,
  panelSetCount,
  panelSummary,
  panelUse,
  paramPanels,
  setPath,
  unsetPath,
  type ParamPanel,
  type Params,
} from './params';

const model = defineModel<Params>({ required: true });

const props = withDefaults(
  defineProps<{
    /** The effector action's parameters (schema, operator defaults, locked paths). */
    params?: EffectorActionParams | null;
    /** Server errors keyed by dotted path, without the `params.` prefix. */
    errors?: FieldErrors;
    disabled?: boolean;
    /** Start expanded. */
    expanded?: boolean;
    /** The rule's kind; unset shows every transition. */
    ruleKind?: RuleKind;
    /** The action's `repeat`; unset doesn't gate the repeat transitions. */
    repeat?: string | null;
  }>(),
  {
    params: undefined,
    errors: () => ({}),
    disabled: false,
    expanded: false,
    ruleKind: undefined,
    repeat: undefined,
  },
);

const panels = computed(() => paramPanels(props.params?.schema));
const ctx = computed(() => ({
  ruleKind: props.ruleKind,
  repeat: props.repeat,
}));
const use = (p: ParamPanel) => panelUse(p, ctx.value);
const note = (p: ParamPanel) => panelNote(use(p), ctx.value);
const setCount = computed(() => countSet(model.value));
const lockedAll = computed(() => !!props.params?.locked?.includes('*'));

// Server errors describe the values as they were sent: setting or resetting a parameter
// drops its error (until the next server response), so its own checks show again.
const dismissed = ref(new Set<string>());
watch(
  () => props.errors,
  () => {
    dismissed.value = new Set();
  },
);
function dismiss(path: string) {
  if (path in props.errors)
    dismissed.value = new Set([...dismissed.value, path]);
}

/** Server errors win; client errors fill in. */
const shownErrors = computed<FieldErrors>(() => ({
  ...checkParams(props.params, model.value),
  ...Object.fromEntries(
    Object.entries(props.errors).filter(([k]) => !dismissed.value.has(k)),
  ),
}));
const errorCount = computed(() => Object.keys(shownErrors.value).length);

function panelErrorCount(p: ParamPanel): number {
  const fields = new Set(panelFields(p).map((f) => f.path));
  return Object.keys(shownErrors.value).filter((k) => fields.has(k)).length;
}
const hasValues = (p: ParamPanel) => panelSetCount(p, model.value) > 0;

/** A panel that can't happen is shown only while it holds values or errors. */
const shownPanels = computed(() =>
  panels.value.filter(
    (p) => use(p) !== 'unused' || hasValues(p) || panelErrorCount(p) > 0,
  ),
);
/** Greyed-out panels open only to remove what they hold. */
const canOpen = (p: ParamPanel) =>
  use(p) === 'active' || hasValues(p) || panelErrorCount(p) > 0;

function headerSummary(p: ParamPanel): string {
  const summary = panelSummary(p, props.params, model.value);
  if (use(p) === 'active') return summary;
  return hasValues(p) ? `${note(p)} · ${summary}` : note(p);
}

// Each panel starts open when it holds values or errors; after that the user decides,
// except that new server errors open their panels again.
const panelOpen = ref<Record<string, boolean>>({});
watch(
  panels,
  (ps) => {
    for (const p of ps) {
      if (!(p.path in panelOpen.value)) {
        panelOpen.value[p.path] = hasValues(p) || panelErrorCount(p) > 0;
      }
    }
  },
  { immediate: true },
);
const isPanelOpen = (p: ParamPanel) => canOpen(p) && !!panelOpen.value[p.path];
function togglePanel(p: ParamPanel) {
  if (!canOpen(p)) return;
  panelOpen.value[p.path] = !isPanelOpen(p);
}

/** The fields on screen: in a shown panel, and not hidden by `x-ccf-depends-on`. */
const fieldPaths = computed(
  () =>
    new Set(
      shownPanels.value.flatMap((p) =>
        panelFields(p)
          .filter((f) => isFieldShown(props.params, model.value, f))
          .map((f) => f.path),
      ),
    ),
);
/** Errors for paths the form shows no field for (unknown or hidden parameters). */
const orphanErrors = computed<FieldErrors>(() =>
  Object.fromEntries(
    Object.entries(shownErrors.value).filter(([p]) => !fieldPaths.value.has(p)),
  ),
);

const open = ref(props.expanded || Object.keys(props.errors).length > 0);
watch(
  () => props.errors,
  (e) => {
    if (!Object.keys(e).length) return;
    open.value = true;
    for (const p of panels.value) {
      if (panelFields(p).some((f) => f.path in e))
        panelOpen.value[p.path] = true;
    }
  },
);

function set(path: string, value: unknown) {
  dismiss(path);
  model.value = setPath(model.value, path, value);
}

function reset(path: string) {
  dismiss(path);
  model.value = unsetPath(model.value, path);
}
</script>
