<template>
  <div class="space-y-1">
    <div
      ref="host"
      class="overflow-hidden rounded-md border border-ccf-300 dark:border-slate-700"
      :style="{ minHeight, maxHeight }"
      data-test="code-editor"
    />
    <p
      v-if="showHint"
      :id="hintId"
      class="text-[0.7rem] text-gray-400 dark:text-slate-500"
    >
      Esc then Tab to leave the editor
    </p>
  </div>
</template>

<script setup lang="ts">
// CodeMirror 6 editor (LLD U2.8). Loaded asynchronously by consumers (see ./index.ts), so
// CodeMirror lives in its own chunk that is fetched only when an editor or diff opens.
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  useId,
  watch,
} from 'vue';
import {
  Compartment,
  EditorState,
  Prec,
  StateEffect,
  StateField,
  Transaction,
  type Extension,
} from '@codemirror/state';
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from '@codemirror/commands';
import { bracketMatching, indentOnInput } from '@codemirror/language';
import { completionStatus } from '@codemirror/autocomplete';
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import { lintGutter, lintKeymap, setDiagnostics } from '@codemirror/lint';
import {
  languageExtension,
  type EditorLanguage,
  type LanguageOptions,
} from './languages';
import {
  activeLineYieldsToSelection,
  editorTheme,
  isDarkMode,
  layoutTheme,
  onDarkModeChange,
} from './theme';
import { toDiagnostics, type EditorDiagnostic } from './diagnostics';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    language: EditorLanguage;
    /** Language-specific settings, e.g. CEL completion declarations. */
    languageOptions?: LanguageOptions;
    readonly?: boolean;
    diagnostics?: EditorDiagnostic[];
    minHeight?: string;
    maxHeight?: string;
    /** Accessible label of the editable content. */
    label: string;
    /**
     * Tab and Shift-Tab move focus like in any form field (no indenting), and Escape
     * closes an open completion or else reaches the page (e.g. closes a dialog). For
     * one-line expressions, where indenting is never needed. Read once, when the editor
     * mounts.
     */
    tabMovesFocus?: boolean;
    /** Wrap long lines instead of scrolling sideways. Read once, when the editor mounts. */
    lineWrapping?: boolean;
    /**
     * `auto`: line numbers only once the text has more than one line, and the lint gutter
     * only while there are diagnostics. `always` shows both.
     */
    gutters?: 'always' | 'auto';
  }>(),
  {
    readonly: false,
    languageOptions: () => ({}),
    diagnostics: () => [],
    minHeight: '120px',
    maxHeight: '480px',
    tabMovesFocus: false,
    lineWrapping: false,
    gutters: 'always',
  },
);

const emit = defineEmits<{ 'update:modelValue': [value: string] }>();

const host = ref<HTMLElement | null>(null);
const view = shallowRef<EditorView | null>(null);
const languageConf = new Compartment();
const readonlyConf = new Compartment();
const themeConf = new Compartment();
const labelConf = new Compartment();
const gutterConf = new Compartment();
const hintId = `code-editor-hint-${useId()}`;
let stopThemeSync: (() => void) | null = null;

// The "Esc then Tab" hint is for editors where Tab indents.
const showHint = computed(() => !props.readonly && !props.tabMovesFocus);

// Where Tab indents, Esc must stay inside the editor: CodeMirror uses it (tab-focus mode,
// closing search), but a document-level listener (e.g. a Dialog's closeOnEscape) would
// also act on it and close the dialog, discarding the text. CodeMirror still handles the
// key (return false).
const keepEscape = EditorView.domEventHandlers({
  keydown(event) {
    if (event.key === 'Escape') event.stopPropagation();
    return false;
  },
});

// Where Tab moves focus, Esc first closes an open completion (and goes no further);
// otherwise it reaches the page like in any form field. Highest precedence, so it sees the
// completion before the completion keymap closes it.
const escapeClosesCompletion = Prec.highest(
  EditorView.domEventHandlers({
    keydown(event, view) {
      if (event.key === 'Escape' && completionStatus(view.state) !== null) {
        event.stopPropagation();
      }
      return false;
    },
  }),
);

// ── Gutters ──────────────────────────────────────────────────────────────────────────
// With `gutters: auto` the gutters follow the text: line numbers from the second line on,
// the lint gutter while there are diagnostics. The shown set is kept in a state field and
// the compartment reconfigured in the same transaction that changes it.

type GutterSet = 'all' | 'lines' | 'lint' | 'none';

function gutterSetOf(lines: number, diagnostics: boolean): GutterSet {
  if (props.gutters === 'always') return 'all';
  if (lines > 1) return diagnostics ? 'all' : 'lines';
  return diagnostics ? 'lint' : 'none';
}

function gutterExt(set: GutterSet): Extension {
  const lines =
    set === 'all' || set === 'lines'
      ? [lineNumbers(), highlightActiveLineGutter()]
      : [];
  return [lines, set === 'all' || set === 'lint' ? lintGutter() : []];
}

const setGutters = StateEffect.define<GutterSet>();
const gutterField = StateField.define<GutterSet>({
  create: (state) => gutterSetOf(state.doc.lines, props.diagnostics.length > 0),
  update(value, tr) {
    for (const e of tr.effects) if (e.is(setGutters)) return e.value;
    return value;
  },
});

/** Effects that switch the gutters when `set` differs from the shown one. */
function gutterEffects(state: EditorState, set: GutterSet) {
  return state.field(gutterField, false) === set
    ? []
    : [gutterConf.reconfigure(gutterExt(set)), setGutters.of(set)];
}

const gutterSync = EditorState.transactionExtender.of((tr) => {
  if (!tr.docChanged) return null;
  const effects = gutterEffects(
    tr.startState,
    gutterSetOf(tr.newDoc.lines, props.diagnostics.length > 0),
  );
  return effects.length ? { effects } : null;
});

function readonlyExt(ro: boolean) {
  return [EditorState.readOnly.of(ro), EditorView.editable.of(!ro)];
}

// The "Esc then Tab" hint describes the editable content to screen readers.
function labelExt(label: string, ro: boolean) {
  return EditorView.contentAttributes.of(
    ro || props.tabMovesFocus
      ? { 'aria-label': label }
      : { 'aria-label': label, 'aria-describedby': hintId },
  );
}

function applyDiagnostics() {
  const v = view.value;
  if (!v) return;
  const spec = setDiagnostics(
    v.state,
    toDiagnostics(v.state.doc, props.diagnostics),
  );
  v.dispatch(spec, {
    effects: gutterEffects(
      v.state,
      gutterSetOf(v.state.doc.lines, props.diagnostics.length > 0),
    ),
  });
}

onMounted(() => {
  if (!host.value) return;
  const state = EditorState.create({
    doc: props.modelValue,
    extensions: [
      gutterField,
      gutterConf.of(
        gutterExt(
          gutterSetOf(
            props.modelValue.split('\n').length,
            props.diagnostics.length > 0,
          ),
        ),
      ),
      gutterSync,
      // A one-line expression's active line is the whole text: nothing to point out.
      props.tabMovesFocus ? [] : highlightActiveLine(),
      activeLineYieldsToSelection,
      history(),
      drawSelection(),
      bracketMatching(),
      indentOnInput(),
      highlightSelectionMatches(),
      keymap.of([
        ...defaultKeymap,
        ...historyKeymap,
        ...searchKeymap,
        ...lintKeymap,
        ...(props.tabMovesFocus ? [] : [indentWithTab]),
      ]),
      languageConf.of(
        languageExtension(props.language, true, props.languageOptions),
      ),
      readonlyConf.of(readonlyExt(props.readonly)),
      themeConf.of(editorTheme(isDarkMode())),
      labelConf.of(labelExt(props.label, props.readonly)),
      layoutTheme,
      props.tabMovesFocus ? escapeClosesCompletion : keepEscape,
      props.lineWrapping ? EditorView.lineWrapping : [],
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          const text = update.state.doc.toString();
          if (text !== props.modelValue) emit('update:modelValue', text);
        }
      }),
    ],
  });
  view.value = new EditorView({ state, parent: host.value });
  applyDiagnostics();

  stopThemeSync = onDarkModeChange((dark) => {
    view.value?.dispatch({ effects: themeConf.reconfigure(editorTheme(dark)) });
  });
});

onBeforeUnmount(() => {
  stopThemeSync?.();
  view.value?.destroy();
  view.value = null;
});

// External model changes replace the document, only when they differ (no echo loops).
watch(
  () => props.modelValue,
  (value) => {
    const v = view.value;
    if (!v || value === v.state.doc.toString()) return;
    // Not undoable: undo must never bring back a different document (e.g. another module).
    v.dispatch({
      changes: { from: 0, to: v.state.doc.length, insert: value },
      annotations: Transaction.addToHistory.of(false),
    });
    applyDiagnostics();
  },
);

watch(
  () => [props.language, props.languageOptions] as const,
  ([lang, options]) => {
    view.value?.dispatch({
      effects: languageConf.reconfigure(languageExtension(lang, true, options)),
    });
  },
);

watch(
  () => props.readonly,
  (ro) => {
    view.value?.dispatch({
      effects: [
        readonlyConf.reconfigure(readonlyExt(ro)),
        labelConf.reconfigure(labelExt(props.label, ro)),
      ],
    });
  },
);

watch(
  () => props.label,
  (label) => {
    view.value?.dispatch({
      effects: labelConf.reconfigure(labelExt(label, props.readonly)),
    });
  },
);

watch(() => props.diagnostics, applyDiagnostics, { deep: true });

defineExpose({ view });
</script>
