// A synchronous stand-in for the async CodeMirror editor (@/components/code-editor).
import { defineComponent, h } from 'vue';

export const CodeEditor = defineComponent({
  name: 'CodeEditor',
  props: {
    modelValue: null,
    readonly: Boolean,
    language: null,
    languageOptions: null,
    diagnostics: null,
    label: null,
    minHeight: null,
    maxHeight: null,
    // Boolean props: a bare attribute (`tab-moves-focus`) is true.
    tabMovesFocus: Boolean,
    lineWrapping: Boolean,
    gutters: null,
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    return () =>
      h('textarea', {
        class: 'code-editor-stub',
        'aria-label': props.label,
        'data-language': props.language,
        readonly: props.readonly,
        value: props.modelValue,
        onInput: (e: Event) =>
          emit('update:modelValue', (e.target as HTMLTextAreaElement).value),
      });
  },
});

export const CodeMergeView = defineComponent({
  name: 'CodeMergeView',
  setup: () => () => h('div'),
});
