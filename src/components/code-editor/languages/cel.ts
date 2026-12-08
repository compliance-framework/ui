// CEL for CodeMirror: stream highlighting (identifiers, fields, functions, strings, numbers,
// operators, comments) and completion from a rule source's declarations.
import {
  StreamLanguage,
  type StreamParser,
  type StringStream,
} from '@codemirror/language';
import {
  autocompletion,
  type CompletionContext,
  type CompletionResult,
  type CompletionSource,
} from '@codemirror/autocomplete';
import type { Extension } from '@codemirror/state';
import { completeCel, type CelDeclarations } from './cel-completion';

interface CelState {
  afterDot: boolean;
}

const OPERATOR = /^(?:&&|\|\||==|!=|<=|>=|[-+*/%<>!?:])/;
const NUMBER =
  /^(?:0x[0-9a-fA-F]+u?|\d+\.\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|\d+[eE][+-]?\d+|\d+u?)/;

function token(stream: StringStream, state: CelState): string | null {
  if (stream.eatSpace()) return null;
  const afterDot = state.afterDot;
  state.afterDot = false;

  if (stream.match('//')) {
    stream.skipToEnd();
    return 'comment';
  }
  if (
    stream.match(/^[rRbB]{0,2}"""[\s\S]*?(?:"""|$)/) ||
    stream.match(/^[rRbB]{0,2}'''[\s\S]*?(?:'''|$)/) ||
    stream.match(/^[rRbB]{0,2}"(?:[^"\\]|\\.)*"?/) ||
    stream.match(/^[rRbB]{0,2}'(?:[^'\\]|\\.)*'?/)
  ) {
    return 'string';
  }
  if (!afterDot && stream.match(NUMBER)) return 'number';
  if (stream.match(/^(?:true|false)\b/)) return 'bool';
  if (stream.match(/^null\b/)) return 'null';
  if (stream.match(/^in\b/)) return 'keyword';
  if (stream.match(/^[A-Za-z_]\w*/)) {
    if (afterDot) return 'propertyName';
    return stream.match(/^\s*\(/, false)
      ? 'variableName.standard'
      : 'variableName';
  }
  if (stream.eat('.')) {
    state.afterDot = true;
    return 'punctuation';
  }
  if (stream.match(OPERATOR)) return 'operator';
  if (stream.eat(/[()[\]{},]/)) return 'bracket';
  stream.next();
  return null;
}

export const celStreamParser: StreamParser<CelState> = {
  name: 'cel',
  startState: () => ({ afterDot: false }),
  token,
  languageData: { commentTokens: { line: '//' } },
};

export const celLanguage = StreamLanguage.define(celStreamParser);

/** A CodeMirror completion source over `completeCel`. */
export function celCompletionSource(decl: CelDeclarations): CompletionSource {
  return (context: CompletionContext): CompletionResult | null => {
    const textBefore = context.state.doc.sliceString(0, context.pos);
    const result = completeCel(textBefore, decl, context.explicit);
    if (!result) return null;
    return {
      from: result.from,
      options: result.options.map((o) => ({
        label: o.label,
        type: o.type,
        detail: o.detail,
        info: o.info,
        apply: o.apply,
      })),
      validFor: /^\w*$/,
    };
  };
}

/** CEL highlighting, plus completion when declarations are given. */
export function cel(decl?: CelDeclarations): Extension {
  return decl
    ? [celLanguage, autocompletion({ override: [celCompletionSource(decl)] })]
    : [celLanguage];
}

export type { CelDeclarations } from './cel-completion';
