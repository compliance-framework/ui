import type { Extension } from '@codemirror/state';
import { yaml } from '@codemirror/lang-yaml';
import { json, jsonParseLinter } from '@codemirror/lang-json';
import { linter } from '@codemirror/lint';
import { cel, type CelDeclarations } from './cel';

export type EditorLanguage = 'yaml' | 'json' | 'cel' | 'text';

export interface LanguageOptions {
  /** CEL completion: the declarations of a rule source. */
  cel?: CelDeclarations;
}

export function languageExtension(
  language: EditorLanguage,
  lint = true,
  options: LanguageOptions = {},
): Extension {
  switch (language) {
    case 'yaml':
      return yaml();
    case 'json':
      return lint ? [json(), linter(jsonParseLinter())] : json();
    case 'cel':
      return cel(options.cel);
    default:
      return [];
  }
}
