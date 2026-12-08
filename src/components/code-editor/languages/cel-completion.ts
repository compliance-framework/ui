// Completion for CEL expressions (effector rules), from a source's declarations
// (GET /api/rules/sources). Pure: it works on the text before the cursor, so it is testable
// without an editor. `cel.ts` wraps it as a CodeMirror completion source.
//
// What it completes:
//   - at the top level: the source's variables (`subject`, `now`), variables bound by
//     macros (`c` in `subject.components.filter(c, c.…)`), global functions, keywords, and
//     the `math.` namespace when the math extension is on;
//   - after `x.`: the fields of x's declared type, or the methods of strings, lists,
//     timestamps and durations;
//   - after `[`: nothing. Map keys (labels) are data, so the editor doesn't guess them.

import type { RuleSource } from '@/types/effectors';

export type CelDeclarations = Pick<
  RuleSource,
  'variables' | 'types' | 'functions' | 'extensions'
>;

export interface CelCompletionOption {
  label: string;
  type:
    'variable' | 'property' | 'function' | 'method' | 'keyword' | 'namespace';
  detail?: string;
  info?: string;
  /** Text inserted, when it differs from the label (e.g. `size()`). */
  apply?: string;
}

export interface CelCompletionResult {
  /** Offset in the text where the replaced word starts. */
  from: number;
  options: CelCompletionOption[];
}

const fn = (
  label: string,
  detail: string,
  type: CelCompletionOption['type'] = 'function',
): CelCompletionOption => ({ label, type, detail, apply: `${label}(` });

const GLOBAL_FUNCTIONS: CelCompletionOption[] = [
  fn('has', 'has(x.field) → bool: whether an optional field is set'),
  fn('size', 'size(x) → int'),
  fn('int', 'int(x) → int'),
  fn('uint', 'uint(x) → uint'),
  fn('double', 'double(x) → double'),
  fn('string', 'string(x) → string'),
  fn('bool', 'bool(x) → bool'),
  fn('timestamp', 'timestamp(string) → timestamp'),
  fn('duration', 'duration(string) → duration, e.g. duration("24h")'),
  fn('type', 'type(x) → type'),
  fn('dyn', 'dyn(x) → dyn'),
];

const KEYWORDS: CelCompletionOption[] = ['true', 'false', 'null', 'in'].map(
  (label) => ({ label, type: 'keyword' }),
);

const LIST_MACROS: CelCompletionOption[] = [
  fn('all', 'all(x, p) → bool: p holds for every element', 'method'),
  fn('exists', 'exists(x, p) → bool: p holds for some element', 'method'),
  fn('exists_one', 'exists_one(x, p) → bool', 'method'),
  fn('filter', 'filter(x, p) → list: the elements where p holds', 'method'),
  fn('map', 'map(x, e) → list: e for each element', 'method'),
  fn('size', 'size() → int', 'method'),
];

const LIST_EXTENSION: CelCompletionOption[] = [
  fn('slice', 'slice(start, end) → list', 'method'),
  fn('flatten', 'flatten() → list', 'method'),
  fn('distinct', 'distinct() → list', 'method'),
  fn('reverse', 'reverse() → list', 'method'),
  fn('sort', 'sort() → list', 'method'),
  fn('first', 'first() → optional', 'method'),
  fn('last', 'last() → optional', 'method'),
  fn('join', 'join(separator) → string (list of strings)', 'method'),
];

const STRING_METHODS: CelCompletionOption[] = [
  fn('contains', 'contains(string) → bool', 'method'),
  fn('startsWith', 'startsWith(string) → bool', 'method'),
  fn('endsWith', 'endsWith(string) → bool', 'method'),
  fn('matches', 'matches(regex) → bool (RE2)', 'method'),
  fn('size', 'size() → int', 'method'),
];

const STRING_EXTENSION: CelCompletionOption[] = [
  fn('lowerAscii', 'lowerAscii() → string', 'method'),
  fn('upperAscii', 'upperAscii() → string', 'method'),
  fn('trim', 'trim() → string', 'method'),
  fn('replace', 'replace(old, new) → string', 'method'),
  fn('split', 'split(separator) → list(string)', 'method'),
  fn('substring', 'substring(start, end) → string', 'method'),
  fn('indexOf', 'indexOf(string) → int', 'method'),
  fn('lastIndexOf', 'lastIndexOf(string) → int', 'method'),
  fn('charAt', 'charAt(int) → string', 'method'),
  fn('format', 'format(list) → string', 'method'),
];

const TIMESTAMP_METHODS: CelCompletionOption[] = [
  'getFullYear',
  'getMonth',
  'getDayOfMonth',
  'getDayOfWeek',
  'getDayOfYear',
  'getHours',
  'getMinutes',
  'getSeconds',
  'getMilliseconds',
].map((m) => fn(m, `${m}([timezone]) → int`, 'method'));

const DURATION_METHODS: CelCompletionOption[] = [
  'getHours',
  'getMinutes',
  'getSeconds',
  'getMilliseconds',
].map((m) => fn(m, `${m}() → int`, 'method'));

const MATH_FUNCTIONS: CelCompletionOption[] = [
  'greatest',
  'least',
  'ceil',
  'floor',
  'round',
  'trunc',
  'abs',
  'sign',
  'isNaN',
  'isInf',
].map((m) => fn(m, `math.${m}(…)`));

/** The element type of `list(T)`, or the key type of `map(K, V)`. */
function elementType(type: string): string | undefined {
  const list = /^list\((.*)\)$/.exec(type);
  if (list) return list[1].trim();
  const map = /^map\(([^,]+),/.exec(type);
  if (map) return map[1].trim();
  return undefined;
}

function hasExtension(decl: CelDeclarations, name: string): boolean {
  return (decl.extensions ?? []).includes(name);
}

/** Variables bound by macros before the cursor: `filter(c, …)` binds c. */
function macroBindings(
  text: string,
  resolve: (path: string[], scope: Map<string, string>) => string | undefined,
): Map<string, string> {
  const scope = new Map<string, string>();
  const re =
    /([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\.(all|exists|exists_one|filter|map)\(\s*([A-Za-z_]\w*)\s*,/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const type = resolve(m[1].split('.'), scope);
    const elem = type ? elementType(type) : undefined;
    if (elem) scope.set(m[3], elem);
  }
  return scope;
}

/** Whether the cursor sits inside a string literal. */
function insideString(text: string): boolean {
  let quote: string | null = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '/' && text[i + 1] === '/') {
      // A comment runs to the end of the line.
      const nl = text.indexOf('\n', i);
      if (nl === -1) return true;
      i = nl;
    }
  }
  return quote !== null;
}

/**
 * Completions at the end of `textBefore` (the text from the start of the expression to the
 * cursor). `explicit` is true when the user asked for completion (Ctrl-Space): then an empty
 * word still completes at the top level.
 */
export function completeCel(
  textBefore: string,
  decl: CelDeclarations,
  explicit = false,
): CelCompletionResult | null {
  if (insideString(textBefore)) return null;
  // Map keys are data: no suggestions inside an index.
  if (/\[\s*[\w"'-]*$/.test(textBefore)) return null;

  const types = new Map(decl.types.map((t) => [t.name, t]));

  const resolve = (
    path: string[],
    scope: Map<string, string>,
  ): string | undefined => {
    const [head, ...rest] = path;
    let type =
      scope.get(head) ?? decl.variables.find((v) => v.name === head)?.type;
    for (const segment of rest) {
      if (!type) return undefined;
      const field = types.get(type)?.fields.find((f) => f.name === segment);
      type = field?.type;
    }
    return type;
  };

  const scope = macroBindings(textBefore, resolve);

  const member = /([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\.(\w*)$/.exec(textBefore);
  if (member) {
    const partial = member[2];
    const from = textBefore.length - partial.length;
    const path = member[1].split('.');
    if (path.length === 1 && path[0] === 'math' && hasExtension(decl, 'math')) {
      return { from, options: MATH_FUNCTIONS };
    }
    const type = resolve(path, scope);
    const options = membersOf(type, types, decl);
    return options.length ? { from, options } : null;
  }

  const word = /([A-Za-z_]\w*)$/.exec(textBefore);
  // Not after a digit or a dot: those aren't identifiers.
  if (!word && !explicit) return null;
  const partial = word?.[1] ?? '';
  const from = textBefore.length - partial.length;
  const options: CelCompletionOption[] = [
    ...[...scope.entries()].map(([name, type]): CelCompletionOption => ({
      label: name,
      type: 'variable',
      detail: type,
    })),
    ...decl.variables
      .filter((v) => !scope.has(v.name))
      .map((v): CelCompletionOption => ({
        label: v.name,
        type: 'variable',
        detail: v.type,
        info: v.description,
      })),
    ...decl.functions.map((f): CelCompletionOption => ({
      label: f.name,
      type: 'function',
      detail: f.signature,
      info: f.description,
      apply: `${f.name}(`,
    })),
    ...GLOBAL_FUNCTIONS,
    ...(hasExtension(decl, 'math')
      ? [
          {
            label: 'math',
            type: 'namespace' as const,
            detail: 'math extension',
          },
        ]
      : []),
    ...KEYWORDS,
  ];
  return { from, options };
}

function membersOf(
  type: string | undefined,
  types: Map<string, CelDeclarations['types'][number]>,
  decl: CelDeclarations,
): CelCompletionOption[] {
  if (!type) return [];
  const declared = types.get(type);
  if (declared) {
    return declared.fields.map((f) => ({
      label: f.name,
      type: 'property',
      detail: f.optional ? `${f.type} (optional: check has())` : f.type,
      info: f.description,
    }));
  }
  if (type.startsWith('list(')) {
    return [
      ...LIST_MACROS,
      ...(hasExtension(decl, 'lists') ? LIST_EXTENSION : []),
    ];
  }
  if (type === 'string') {
    return [
      ...STRING_METHODS,
      ...(hasExtension(decl, 'strings') ? STRING_EXTENSION : []),
    ];
  }
  if (type === 'timestamp') return TIMESTAMP_METHODS;
  if (type === 'duration') return DURATION_METHODS;
  return [];
}

/** A save-time issue: "line 1, col 9: undefined field 'staus'". */
export interface CelIssue {
  row: number;
  col: number;
  message: string;
}

/**
 * Splits an API expression error ("line L, col C: msg; line …") into positioned issues.
 * A message without a position is placed at the start.
 */
export function parseCelIssues(message: string | undefined): CelIssue[] {
  if (!message?.trim()) return [];
  const re = /line (\d+), col (\d+): /g;
  const starts: { index: number; row: number; col: number; len: number }[] = [];
  for (let m = re.exec(message); m; m = re.exec(message)) {
    starts.push({
      index: m.index,
      row: Number(m[1]),
      col: Number(m[2]),
      len: m[0].length,
    });
  }
  if (!starts.length) return [{ row: 1, col: 1, message: message.trim() }];
  const issues: CelIssue[] = [];
  const lead = message.slice(0, starts[0].index).replace(/;\s*$/, '').trim();
  if (lead) issues.push({ row: 1, col: 1, message: lead });
  starts.forEach((s, i) => {
    const end = i + 1 < starts.length ? starts[i + 1].index : message.length;
    const text = message
      .slice(s.index + s.len, end)
      .replace(/;\s*$/, '')
      .trim();
    issues.push({ row: s.row, col: s.col, message: text });
  });
  return issues;
}
