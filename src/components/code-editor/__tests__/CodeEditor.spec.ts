import { describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent } from 'vue';
import CodeEditor from '../CodeEditor.vue';

function mountEditor(props: Record<string, unknown> = {}) {
  return mount(CodeEditor, {
    props: {
      modelValue: 'a: 1\n',
      language: 'yaml',
      label: 'Overlay YAML',
      ...props,
    },
    attachTo: document.body,
  });
}

describe('CodeEditor (CodeMirror 6)', () => {
  it('renders the model value and emits edits (v-model both ways)', async () => {
    const wrapper = mountEditor();
    const view = (
      wrapper.vm as unknown as {
        view: {
          state: { doc: { toString(): string } };
          dispatch: (t: unknown) => void;
        };
      }
    ).view;
    expect(view.state.doc.toString()).toBe('a: 1\n');
    expect(wrapper.find('.cm-content').attributes('aria-label')).toBe(
      'Overlay YAML',
    );

    view.dispatch({ changes: { from: 0, insert: 'b: 2\n' } });
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['b: 2\na: 1\n']);

    await wrapper.setProps({ modelValue: 'c: 3\n' });
    expect(view.state.doc.toString()).toBe('c: 3\n');
    // External changes do not echo back.
    expect(wrapper.emitted('update:modelValue')).toHaveLength(1);
    wrapper.unmount();
  });

  it('is read-only when asked', async () => {
    const wrapper = mountEditor({ readonly: true });
    expect(wrapper.find('.cm-content').attributes('contenteditable')).toBe(
      'false',
    );
    expect(wrapper.text()).not.toContain('Esc then Tab');
    await wrapper.setProps({ readonly: false });
    expect(wrapper.find('.cm-content').attributes('contenteditable')).toBe(
      'true',
    );
    expect(wrapper.text()).toContain('Esc then Tab to leave the editor');
    wrapper.unmount();
  });

  it('keeps Escape inside the editor so a dialog does not close on it', () => {
    const wrapper = mountEditor();
    const onDocument = vi.fn();
    document.addEventListener('keydown', onDocument);
    try {
      const content = wrapper.find('.cm-content').element;
      content.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      expect(onDocument).not.toHaveBeenCalled();
      // Other keys still bubble.
      content.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'a', bubbles: true }),
      );
      expect(onDocument).toHaveBeenCalledTimes(1);
    } finally {
      document.removeEventListener('keydown', onDocument);
      wrapper.unmount();
    }
  });

  it('describes the editable content with the "Esc then Tab" hint', async () => {
    const wrapper = mountEditor();
    const hint = wrapper.find('p');
    expect(hint.attributes('aria-hidden')).toBeUndefined();
    const id = hint.attributes('id');
    expect(id).toBeTruthy();
    expect(wrapper.find('.cm-content').attributes('aria-describedby')).toBe(id);
    // Unique per editor in the app.
    const both = mount(
      defineComponent({
        components: { CodeEditor },
        template: `<div>
          <CodeEditor model-value="" language="yaml" label="A" />
          <CodeEditor model-value="" language="yaml" label="B" />
        </div>`,
      }),
      { attachTo: document.body },
    );
    const ids = both.findAll('p').map((p) => p.attributes('id'));
    expect(ids).toHaveLength(2);
    expect(ids[0]).not.toBe(ids[1]);
    both.unmount();
    await wrapper.setProps({ readonly: true });
    expect(
      wrapper.find('.cm-content').attributes('aria-describedby'),
    ).toBeUndefined();
    wrapper.unmount();
  });

  it('takes min/max height from the host, following prop changes', async () => {
    const wrapper = mountEditor({ minHeight: '100px', maxHeight: '300px' });
    const host = wrapper.find('[data-test="code-editor"]')
      .element as HTMLElement;
    expect(host.style.maxHeight).toBe('300px');
    await wrapper.setProps({ maxHeight: '200px' });
    expect(host.style.maxHeight).toBe('200px');
    expect(host.style.minHeight).toBe('100px');
    wrapper.unmount();
  });

  it('renders diagnostics', async () => {
    const wrapper = mountEditor({
      modelValue: 'plugins:\n  ssh:\n    source: [\n',
      language: 'yaml',
      diagnostics: [
        { row: 3, col: 13, message: 'unexpected end', severity: 'error' },
      ],
    });
    await flushPromises();
    expect(wrapper.find('.cm-lintRange').exists()).toBe(true);
    expect(wrapper.find('.cm-lintRange-error').exists()).toBe(true);
    await wrapper.setProps({ diagnostics: [] });
    expect(wrapper.find('.cm-lintRange').exists()).toBe(false);
    wrapper.unmount();
  });
  it('does not put external document replacements in the undo history', async () => {
    const { undo } = await import('@codemirror/commands');
    const wrapper = mountEditor({ modelValue: 'module A\n' });
    const view = (wrapper.vm as unknown as { view: Parameters<typeof undo>[0] })
      .view;
    await wrapper.setProps({ modelValue: 'module B\n' });
    expect(undo(view)).toBe(false);
    expect(view.state.doc.toString()).toBe('module B\n');
    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    wrapper.unmount();
  });

  describe('tabMovesFocus (one-line expressions)', () => {
    type View = import('@codemirror/view').EditorView;
    const viewOf = (w: { vm: unknown }) => (w.vm as { view: View }).view;
    const key = (k: string, init: KeyboardEventInit = {}) =>
      new KeyboardEvent('keydown', { key: k, bubbles: true, ...init });

    it('leaves Tab to the browser, so focus moves on', async () => {
      const { runScopeHandlers } = await import('@codemirror/view');
      const plain = mountEditor({ modelValue: 'a' });
      const cel = mountEditor({
        modelValue: 'a',
        language: 'cel',
        tabMovesFocus: true,
      });
      // Where Tab indents, the editor takes the key; with tabMovesFocus nothing binds it.
      expect(runScopeHandlers(viewOf(plain), key('Tab'), 'editor')).toBe(true);
      expect(runScopeHandlers(viewOf(cel), key('Tab'), 'editor')).toBe(false);
      expect(
        runScopeHandlers(viewOf(cel), key('Tab', { shiftKey: true }), 'editor'),
      ).toBe(false);
      expect(viewOf(cel).state.doc.toString()).toBe('a');
      plain.unmount();
      cel.unmount();
    });

    it('drops the "Esc then Tab" hint', () => {
      const wrapper = mountEditor({ language: 'cel', tabMovesFocus: true });
      expect(wrapper.text()).not.toContain('Esc then Tab');
      expect(
        wrapper.find('.cm-content').attributes('aria-describedby'),
      ).toBeUndefined();
      wrapper.unmount();
    });

    it('lets Escape reach the page when no completion is open', () => {
      const wrapper = mountEditor({ language: 'cel', tabMovesFocus: true });
      const onDocument = vi.fn();
      document.addEventListener('keydown', onDocument);
      try {
        wrapper.find('.cm-content').element.dispatchEvent(key('Escape'));
        expect(onDocument).toHaveBeenCalledTimes(1);
      } finally {
        document.removeEventListener('keydown', onDocument);
        wrapper.unmount();
      }
    });

    it('keeps Escape for an open completion, which it closes', async () => {
      const { startCompletion, completionStatus } =
        await import('@codemirror/autocomplete');
      const wrapper = mountEditor({
        modelValue: 'sub',
        language: 'cel',
        languageOptions: {
          cel: {
            variables: [{ name: 'subject', type: 'Subject', description: '' }],
            types: [],
            functions: [],
            extensions: [],
          },
        },
        tabMovesFocus: true,
      });
      const view = viewOf(wrapper);
      view.dispatch({ selection: { anchor: 3 } });
      view.focus();
      startCompletion(view);
      await vi.waitFor(() =>
        expect(completionStatus(view.state)).toBe('active'),
      );
      const onDocument = vi.fn();
      document.addEventListener('keydown', onDocument);
      try {
        view.contentDOM.dispatchEvent(key('Escape'));
        expect(onDocument).not.toHaveBeenCalled();
        expect(completionStatus(view.state)).toBeNull();
        // The next Escape reaches the page.
        view.contentDOM.dispatchEvent(key('Escape'));
        expect(onDocument).toHaveBeenCalledTimes(1);
      } finally {
        document.removeEventListener('keydown', onDocument);
        wrapper.unmount();
      }
    });
  });

  describe('selection over the active line', () => {
    type View = import('@codemirror/view').EditorView;
    const viewOf = (w: { vm: unknown }) => (w.vm as { view: View }).view;

    it('highlights no active line in a one-line expression editor', () => {
      const yaml = mountEditor();
      const cel = mountEditor({
        modelValue: 'a == 1',
        language: 'cel',
        tabMovesFocus: true,
      });
      expect(yaml.find('.cm-activeLine').exists()).toBe(true);
      expect(cel.find('.cm-activeLine').exists()).toBe(false);
      yaml.unmount();
      cel.unmount();
    });

    it('drops the active line background while text is selected', async () => {
      const wrapper = mountEditor({ modelValue: 'a: 1\nb: 2\n' });
      const view = viewOf(wrapper);
      const editor = () => view.dom.classList;
      expect(editor()).not.toContain('cm-hasSelection');
      view.dispatch({ selection: { anchor: 0, head: 3 } });
      expect(editor()).toContain('cm-hasSelection');
      // The active line is still marked; only its background yields.
      expect(wrapper.find('.cm-activeLine').exists()).toBe(true);
      view.dispatch({ selection: { anchor: 2 } });
      expect(editor()).not.toContain('cm-hasSelection');

      // The rule is scoped to the editor and outranks `.cm-activeLine` (3 classes vs 2).
      const css = [...document.querySelectorAll('style')]
        .map((s) => s.textContent ?? '')
        .concat(
          [...(document.adoptedStyleSheets ?? [])].flatMap((sheet) =>
            [...sheet.cssRules].map((r) => r.cssText),
          ),
        )
        .join('\n');
      expect(css).toMatch(
        /\.[^\s{,]+\.cm-hasSelection \.cm-activeLine\s*\{\s*background-color:\s*transparent/,
      );
      wrapper.unmount();
    });
  });

  it('wraps long lines when asked', () => {
    const plain = mountEditor();
    const wrapped = mountEditor({ lineWrapping: true });
    expect(plain.find('.cm-content').classes()).not.toContain(
      'cm-lineWrapping',
    );
    expect(wrapped.find('.cm-content').classes()).toContain('cm-lineWrapping');
    plain.unmount();
    wrapped.unmount();
  });

  it('keeps the standard selection keys', async () => {
    const { runScopeHandlers } = await import('@codemirror/view');
    const wrapper = mountEditor({
      modelValue: 'subject.status == "ok"',
      language: 'cel',
      tabMovesFocus: true,
    });
    const view = (wrapper.vm as { view: import('@codemirror/view').EditorView })
      .view;
    const press = (k: string, init: KeyboardEventInit = {}) =>
      runScopeHandlers(
        view,
        new KeyboardEvent('keydown', { key: k, ...init }),
        'editor',
      );
    view.dispatch({ selection: { anchor: 0 } });
    expect(press('ArrowRight', { shiftKey: true })).toBe(true);
    expect(view.state.selection.main).toMatchObject({ anchor: 0, head: 1 });
    // Mod is Ctrl off macOS (jsdom): select by group.
    view.dispatch({ selection: { anchor: 0 } });
    expect(press('ArrowRight', { shiftKey: true, ctrlKey: true })).toBe(true);
    expect(view.state.selection.main.head).toBe('subject'.length);
    expect(press('a', { ctrlKey: true })).toBe(true);
    expect(view.state.selection.main).toMatchObject({
      from: 0,
      to: view.state.doc.length,
    });
    wrapper.unmount();
  });

  describe('gutters: auto', () => {
    it('shows line numbers only from the second line on', async () => {
      const wrapper = mountEditor({ modelValue: 'true', gutters: 'auto' });
      const view = (
        wrapper.vm as { view: import('@codemirror/view').EditorView }
      ).view;
      expect(wrapper.find('.cm-lineNumbers').exists()).toBe(false);
      view.dispatch({ changes: { from: 4, insert: '\n&& false' } });
      await flushPromises();
      expect(wrapper.find('.cm-lineNumbers').exists()).toBe(true);
      view.dispatch({ changes: { from: 4, to: view.state.doc.length } });
      await flushPromises();
      expect(wrapper.find('.cm-lineNumbers').exists()).toBe(false);
      wrapper.unmount();
    });

    it('shows the lint gutter only while there are diagnostics', async () => {
      const wrapper = mountEditor({
        modelValue: 'subject.staus',
        gutters: 'auto',
      });
      expect(wrapper.find('.cm-gutter-lint').exists()).toBe(false);
      await wrapper.setProps({
        diagnostics: [
          { row: 1, col: 9, message: 'undefined field', severity: 'error' },
        ],
      });
      await flushPromises();
      expect(wrapper.find('.cm-gutter-lint').exists()).toBe(true);
      expect(wrapper.find('.cm-lineNumbers').exists()).toBe(false);
      await wrapper.setProps({ diagnostics: [] });
      await flushPromises();
      expect(wrapper.find('.cm-gutter-lint').exists()).toBe(false);
      wrapper.unmount();
    });

    it('keeps every gutter by default', () => {
      const wrapper = mountEditor({ modelValue: 'a' });
      expect(wrapper.find('.cm-lineNumbers').exists()).toBe(true);
      expect(wrapper.find('.cm-gutter-lint').exists()).toBe(true);
      wrapper.unmount();
    });
  });
});
