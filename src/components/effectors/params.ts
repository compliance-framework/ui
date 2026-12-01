// Effector action parameters (api docs/effectors/action-parameters.md): pure helpers for the
// schema-driven form and the read-only summaries.
//
// A rule action's `params` hold only the values the rule sets, nested as the schema declares
// them (`{on: {repeated: {text: "…"}}}`). Fields are addressed by dotted path
// (`on.repeated.text`), the same paths the operator's `locked` list and the API's 422 field
// errors (`params.on.repeated.text`) use.
import type { RuleActionParams } from '@/types/effectors';

export type Params = RuleActionParams;

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function split(path: string): string[] {
  return path ? path.split('.') : [];
}

export function joinPath(parent: string, key: string): string {
  return parent ? `${parent}.${key}` : key;
}

/** The value at a dotted path, or undefined. */
export function getPath(
  obj: Record<string, unknown> | null | undefined,
  path: string,
): unknown {
  let cur: unknown = obj ?? undefined;
  for (const k of split(path)) {
    if (!isPlainObject(cur)) return undefined;
    cur = cur[k];
  }
  return cur;
}

/** A copy of `obj` with `value` at `path` (parents created as needed). */
export function setPath(obj: Params, path: string, value: unknown): Params {
  const [head, ...rest] = split(path);
  if (head === undefined) return obj;
  if (!rest.length) return { ...obj, [head]: value };
  const child = isPlainObject(obj[head]) ? (obj[head] as Params) : {};
  return { ...obj, [head]: setPath(child, rest.join('.'), value) };
}

/** A copy of `obj` without `path`; parents left empty are removed too. */
export function unsetPath(obj: Params, path: string): Params {
  const [head, ...rest] = split(path);
  if (head === undefined || !(head in obj)) return obj;
  const out = { ...obj };
  if (!rest.length) {
    delete out[head];
    return out;
  }
  if (!isPlainObject(obj[head])) return obj;
  const child = unsetPath(obj[head] as Params, rest.join('.'));
  if (Object.keys(child).length) out[head] = child;
  else delete out[head];
  return out;
}

/** The set values as (path, value) pairs, depth first; arrays are values. */
export function paramLeaves(
  params: Params | null | undefined,
  parent = '',
): { path: string; value: unknown }[] {
  if (!params) return [];
  const out: { path: string; value: unknown }[] = [];
  for (const [k, v] of Object.entries(params)) {
    const path = joinPath(parent, k);
    if (isPlainObject(v)) out.push(...paramLeaves(v, path));
    else out.push({ path, value: v });
  }
  return out;
}

export function countSet(params: Params | null | undefined): number {
  return paramLeaves(params).length;
}

/** A value for display: strings as written, everything else as compact JSON. */
export function formatParamValue(v: unknown): string {
  if (typeof v === 'string') return v;
  if (v === undefined) return '';
  return JSON.stringify(v);
}
