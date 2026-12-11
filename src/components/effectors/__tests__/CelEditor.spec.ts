import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import CelEditor from '../CelEditor.vue';
import { evidenceSource } from './fixtures';

vi.mock('@/components/code-editor', async () => {
  const stub = await import('./codeEditorStub');
  const real =
    await import('@/components/code-editor/languages/cel-completion');
  return { CodeEditor: stub.CodeEditor, parseCelIssues: real.parseCelIssues };
});

describe('CelEditor', () => {
  it('uses the cel mode with the source declarations for completion', () => {
    const wrapper = mount(CelEditor, {
      props: { modelValue: 'subject.', label: 'When', source: evidenceSource },
    });
    const editor = wrapper.findComponent({ name: 'CodeEditor' });
    expect(editor.props('language')).toBe('cel');
    const cel = editor.props('languageOptions').cel;
    expect(cel.types[0].fields.map((f: { name: string }) => f.name)).toContain(
      'review_deadline',
    );
    expect(cel.extensions).toEqual(['strings', 'lists', 'math']);
  });

  it('behaves like a form field: Tab moves focus, lines wrap, gutters only when needed', () => {
    const wrapper = mount(CelEditor, {
      props: { modelValue: 'true', label: 'When' },
    });
    const editor = wrapper.findComponent({ name: 'CodeEditor' });
    expect(editor.props('tabMovesFocus')).toBe(true);
    expect(editor.props('lineWrapping')).toBe(true);
    expect(editor.props('gutters')).toBe('auto');
  });

  it('shows save-time errors as diagnostics and text', () => {
    const wrapper = mount(CelEditor, {
      props: {
        modelValue: 'subject.staus',
        label: 'When',
        error: "line 1, col 9: undefined field 'staus'",
        warnings: ['unguarded map lookup'],
      },
    });
    const editor = wrapper.findComponent({ name: 'CodeEditor' });
    expect(editor.props('diagnostics')).toEqual([
      {
        row: 1,
        col: 9,
        message: "undefined field 'staus'",
        severity: 'error',
      },
    ]);
    expect(wrapper.find('[data-test="cel-errors"]').text()).toContain(
      "1:9 undefined field 'staus'",
    );
    expect(wrapper.find('[data-test="cel-warnings"]').text()).toContain(
      'unguarded map lookup',
    );
  });

  it('emits edits', async () => {
    const wrapper = mount(CelEditor, {
      props: { modelValue: '', label: 'When' },
    });
    await wrapper.find('textarea').setValue('true');
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['true']);
  });
});
