import { describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { StringStream } from '@codemirror/language';
import { CompletionContext } from '@codemirror/autocomplete';
import { completeCel, parseCelIssues } from '../languages/cel-completion';
import { celCompletionSource, celStreamParser } from '../languages/cel';
import { evidenceSource } from '@/components/effectors/__tests__/fixtures';

const labels = (text: string, explicit = false) =>
  completeCel(text, evidenceSource, explicit)?.options.map((o) => o.label);

describe('CEL completion', () => {
  it('lists the subject fields from the source declaration', () => {
    const result = completeCel('subject.', evidenceSource);
    expect(result?.from).toBe(8);
    expect(result?.options.map((o) => o.label)).toEqual([
      'id',
      'title',
      'status',
      'labels',
      'expires',
      'review_deadline',
      'components',
    ]);
    const expires = result?.options.find((o) => o.label === 'expires');
    expect(expires?.detail).toContain('optional');
    expect(expires?.info).toBe('Expiry.');
  });

  it('replaces the partial word after the dot', () => {
    const result = completeCel('x && subject.sta', evidenceSource);
    expect(result?.from).toBe('x && subject.'.length);
  });

  it('offers top-level variables, functions and keywords', () => {
    const opts = labels('subj');
    expect(opts).toContain('subject');
    expect(opts).toContain('now');
    expect(opts).toContain('has');
    expect(opts).toContain('math');
    expect(opts).toContain('in');
    expect(labels('subject.status == ')).toBeUndefined();
    expect(labels('subject.status == ', true)).toContain('subject');
  });

  it('offers list macros, string and timestamp methods', () => {
    expect(labels('subject.components.')).toEqual(
      expect.arrayContaining(['exists', 'filter', 'map', 'size', 'distinct']),
    );
    expect(labels('subject.status.')).toEqual(
      expect.arrayContaining(['startsWith', 'lowerAscii']),
    );
    expect(labels('now.')).toContain('getHours');
    expect(labels('math.')).toContain('greatest');
  });

  it('binds macro variables to the element type', () => {
    expect(labels('subject.components.filter(c, c.')).toEqual([
      'id',
      'title',
      'labels',
    ]);
    expect(labels('subject.components.exists(c, ')).toBeUndefined();
    expect(labels('subject.components.exists(c, c', true)).toContain('c');
  });

  it('never suggests map keys or completes inside strings', () => {
    expect(completeCel('subject.labels[', evidenceSource)).toBeNull();
    expect(completeCel('subject.labels["tea', evidenceSource)).toBeNull();
    expect(completeCel('"subject.', evidenceSource)).toBeNull();
    expect(completeCel('subject.labels.', evidenceSource)).toBeNull();
  });

  it('works as a CodeMirror completion source', () => {
    const state = EditorState.create({ doc: 'subject.st' });
    const result = celCompletionSource(evidenceSource)(
      new CompletionContext(state, 10, false),
    );
    expect(result && 'from' in result ? result.from : -1).toBe(8);
    expect(
      result && 'options' in result ? result.options.map((o) => o.label) : [],
    ).toContain('status');
  });
});

describe('CEL highlighting', () => {
  function tokens(line: string): [string, string | null][] {
    const stream = new StringStream(line, 2, 2);
    const state = celStreamParser.startState!(2);
    const out: [string, string | null][] = [];
    while (!stream.eol()) {
      const style = celStreamParser.token(stream, state);
      if (stream.current().trim()) out.push([stream.current(), style]);
      stream.start = stream.pos;
    }
    return out;
  }

  it('tokenizes identifiers, fields, strings, numbers and operators', () => {
    expect(
      tokens('has(subject.expires) && subject.score >= 15 || "a" in x // c'),
    ).toEqual([
      ['has', 'variableName.standard'],
      ['(', 'bracket'],
      ['subject', 'variableName'],
      ['.', 'punctuation'],
      ['expires', 'propertyName'],
      [')', 'bracket'],
      ['&&', 'operator'],
      ['subject', 'variableName'],
      ['.', 'punctuation'],
      ['score', 'propertyName'],
      ['>=', 'operator'],
      ['15', 'number'],
      ['||', 'operator'],
      ['"a"', 'string'],
      ['in', 'keyword'],
      ['x', 'variableName'],
      ['// c', 'comment'],
    ]);
    expect(tokens('true null 1.5e3 0x1Fu')).toEqual([
      ['true', 'bool'],
      ['null', 'null'],
      ['1.5e3', 'number'],
      ['0x1Fu', 'number'],
    ]);
  });
});

describe('parseCelIssues', () => {
  it('splits positioned issues', () => {
    expect(
      parseCelIssues(
        "line 1, col 9: undefined field 'staus'; line 2, col 3: found no matching overload",
      ),
    ).toEqual([
      { row: 1, col: 9, message: "undefined field 'staus'" },
      { row: 2, col: 3, message: 'found no matching overload' },
    ]);
  });

  it('places an unpositioned message at the start', () => {
    expect(parseCelIssues('estimated cost 1.2M exceeds 100k')).toEqual([
      { row: 1, col: 1, message: 'estimated cost 1.2M exceeds 100k' },
    ]);
    expect(parseCelIssues(undefined)).toEqual([]);
  });
});

describe('CodeEditor in cel mode', () => {
  it('mounts with completion declarations and highlights CEL', async () => {
    const { mount } = await import('@vue/test-utils');
    const CodeEditor = (await import('../CodeEditor.vue')).default;
    const wrapper = mount(CodeEditor, {
      props: {
        modelValue: 'subject.status == "x"',
        language: 'cel',
        languageOptions: { cel: evidenceSource },
        label: 'When',
      },
      attachTo: document.body,
    });
    expect(wrapper.find('.cm-content').text()).toBe('subject.status == "x"');
    wrapper.unmount();
  });
});
