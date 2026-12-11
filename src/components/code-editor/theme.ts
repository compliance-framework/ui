// CodeMirror themes using the app's Tailwind slate palette, light and dark.

import { EditorView } from '@codemirror/view';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import type { Extension } from '@codemirror/state';

/**
 * The drawn selection (drawSelection), focused and not. CodeMirror's base theme colours it
 * with `&light.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground` (six
 * classes once scoped); these selectors carry seven, so they win whatever the stylesheet
 * order.
 */
function selectionStyles(c: {
  focused: string;
  unfocused: string;
  match: string;
}) {
  return {
    '&.cm-editor > .cm-scroller > .cm-layer.cm-selectionLayer .cm-selectionBackground':
      { backgroundColor: c.unfocused },
    '&.cm-editor.cm-focused > .cm-scroller > .cm-layer.cm-selectionLayer .cm-selectionBackground':
      { backgroundColor: c.focused },
    '.cm-selectionMatch': { backgroundColor: c.match },
  };
}

/** A thin scrollbar that stays visible (overlay scrollbars hide over the text). */
function scrollbarStyles(c: { thumb: string; hover: string }) {
  return {
    '.cm-scroller': {
      scrollbarWidth: 'thin',
      scrollbarColor: `${c.thumb} transparent`,
    },
    '.cm-scroller::-webkit-scrollbar': { width: '8px', height: '8px' },
    '.cm-scroller::-webkit-scrollbar-thumb': {
      backgroundColor: c.thumb,
      borderRadius: '4px',
    },
    '.cm-scroller::-webkit-scrollbar-thumb:hover': { backgroundColor: c.hover },
    '.cm-scroller::-webkit-scrollbar-track, .cm-scroller::-webkit-scrollbar-corner':
      { backgroundColor: 'transparent' },
  };
}

const lightTheme = EditorView.theme(
  {
    '&': { backgroundColor: '#ffffff', color: '#0f172a', fontSize: '13px' },
    '.cm-content': {
      caretColor: '#0f172a',
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    },
    '.cm-gutters': {
      backgroundColor: '#f8fafc',
      color: '#94a3b8',
      borderRight: '1px solid #e2e8f0',
    },
    // Drawn over the selection layer: see activeLineYieldsToSelection.
    '.cm-activeLine': { backgroundColor: 'rgba(241, 245, 249, 0.55)' },
    '.cm-activeLineGutter': { backgroundColor: '#e2e8f0' },
    ...selectionStyles({
      focused: '#bae6fd',
      unfocused: '#e0f2fe',
      match: 'rgba(148, 163, 184, 0.25)',
    }),
    ...scrollbarStyles({ thumb: '#cbd5e1', hover: '#94a3b8' }),
    '&.cm-focused': { outline: '2px solid #38bdf8' },
  },
  { dark: false },
);

const darkTheme = EditorView.theme(
  {
    '&': { backgroundColor: '#0f172a', color: '#e2e8f0', fontSize: '13px' },
    '.cm-content': {
      caretColor: '#e2e8f0',
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    },
    '.cm-gutters': {
      backgroundColor: '#020617',
      color: '#64748b',
      borderRight: '1px solid #1e293b',
    },
    '.cm-activeLine': { backgroundColor: 'rgba(30, 41, 59, 0.45)' },
    '.cm-activeLineGutter': { backgroundColor: '#1e293b' },
    ...selectionStyles({
      focused: '#0369a1',
      unfocused: '#0c4a6e',
      match: 'rgba(148, 163, 184, 0.2)',
    }),
    ...scrollbarStyles({ thumb: '#475569', hover: '#64748b' }),
    '&.cm-focused': { outline: '2px solid #0ea5e9' },
  },
  { dark: true },
);

const lightHighlight = HighlightStyle.define([
  { tag: t.keyword, color: '#7c3aed' },
  { tag: [t.atom, t.bool, t.null], color: '#c2410c' },
  { tag: t.number, color: '#0369a1' },
  { tag: t.string, color: '#15803d' },
  { tag: t.comment, color: '#64748b', fontStyle: 'italic' },
  { tag: t.operator, color: '#be123c' },
  { tag: t.definition(t.variableName), color: '#1d4ed8', fontWeight: '600' },
  { tag: t.special(t.variableName), color: '#b45309' },
  { tag: t.standard(t.variableName), color: '#0e7490' },
  { tag: [t.propertyName, t.attributeName], color: '#1d4ed8' },
  { tag: t.invalid, color: '#dc2626' },
]);

const darkHighlight = HighlightStyle.define([
  { tag: t.keyword, color: '#c4b5fd' },
  { tag: [t.atom, t.bool, t.null], color: '#fdba74' },
  { tag: t.number, color: '#7dd3fc' },
  { tag: t.string, color: '#86efac' },
  { tag: t.comment, color: '#94a3b8', fontStyle: 'italic' },
  { tag: t.operator, color: '#fda4af' },
  { tag: t.definition(t.variableName), color: '#93c5fd', fontWeight: '600' },
  { tag: t.special(t.variableName), color: '#fcd34d' },
  { tag: t.standard(t.variableName), color: '#67e8f9' },
  { tag: [t.propertyName, t.attributeName], color: '#93c5fd' },
  { tag: t.invalid, color: '#f87171' },
]);

export function editorTheme(dark: boolean): Extension {
  return dark
    ? [darkTheme, syntaxHighlighting(darkHighlight)]
    : [lightTheme, syntaxHighlighting(lightHighlight)];
}

/** Whether the app is in dark mode (useTheme toggles `html.dark`). */
export function isDarkMode(): boolean {
  return (
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('dark')
  );
}

/** Calls `cb` whenever the app's dark mode toggles; returns the disposer. */
export function onDarkModeChange(cb: (dark: boolean) => void): () => void {
  if (typeof MutationObserver === 'undefined') return () => undefined;
  const observer = new MutationObserver(() => cb(isDarkMode()));
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  });
  return () => observer.disconnect();
}

/**
 * The active line's background is painted over the drawn selection (the selection layer
 * sits behind the text), so it washes a selection out; in a wrapped one-line editor (CEL)
 * the active line is the whole text and every selection looked barely tinted. While the
 * editor has a non-empty selection it carries `cm-hasSelection` and the active line has no
 * background, in both themes (three classes once scoped: beats the themes' and the base
 * theme's `.cm-activeLine` rules).
 */
export const activeLineYieldsToSelection: Extension = [
  EditorView.editorAttributes.compute(
    ['selection'],
    (state): Record<string, string> =>
      state.selection.ranges.some((r) => !r.empty)
        ? { class: 'cm-hasSelection' }
        : {},
  ),
  EditorView.theme({
    '&.cm-hasSelection .cm-activeLine': { backgroundColor: 'transparent' },
  }),
];

/**
 * Layout shared by every editor. The host element carries min/max height (so prop changes
 * apply without a new theme); the editor inherits them and scrolls inside.
 */
export const layoutTheme = EditorView.theme({
  '&': { minHeight: 'inherit', maxHeight: 'inherit' },
  // The scrollbar gets its own gutter, and the text keeps clear of it (overlay scrollbars
  // take no room): at least the scrollbar's width of padding right and below.
  '.cm-scroller': { overflow: 'auto', scrollbarGutter: 'stable' },
  '.cm-content': { paddingRight: '12px', paddingBottom: '12px' },
});
