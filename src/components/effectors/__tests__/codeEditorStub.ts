// A synchronous stand-in for the async CodeMirror editor (@/components/code-editor).
import { defineComponent, h } from 'vue';

export const CodeEditor = defineComponent({
  name: 'CodeEditor',
  props: [
    'modelValue',
    'readonly',
    'language',
    'languageOptions',
    'diagnostics',
    'label',
    'minHeight',
    'maxHeight',
  ],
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
