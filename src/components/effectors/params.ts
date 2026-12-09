// Effector action parameters (api docs/effectors/action-parameters.md): pure helpers for the
// schema-driven form and the read-only summaries.
//
// A rule action's `params` hold only the values the rule sets, nested as the schema declares
// them (`{on: {repeated: {text: "…"}}}`). Fields are addressed by dotted path
// (`on.repeated.text`), the same paths the operator's `locked` list and the API's 422 field
// errors (`params.on.repeated.text`) use.
import type { FieldErrors } from '@/composables/effectors';
import type {
  EffectorActionParams,
  ParamSchema,
  RuleActionParams,
  RuleKind,
} from '@/types/effectors';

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

/** The schema of the field at `path`, or undefined when the schema has none. */
export function schemaAt(
  schema: ParamSchema | null | undefined,
  path: string,
): ParamSchema | undefined {
  let cur: ParamSchema | undefined = schema ?? undefined;
  for (const k of split(path)) {
    cur = cur?.properties?.[k];
    if (!cur) return undefined;
  }
  return cur;
}

/** Locked by the operator: `*`, the path itself, or one of its parents. */
export function isLocked(
  locked: readonly string[] | null | undefined,
  path: string,
): boolean {
  if (!locked?.length) return false;
  return locked.some(
    (l) => l === '*' || l === path || path.startsWith(`${l}.`),
  );
}

/** The value a field takes when the rule doesn't set it: operator default, else schema's. */
export function defaultFor(
  params: EffectorActionParams | null | undefined,
  path: string,
): unknown {
  const eff = getPath(params?.effectiveDefaults ?? undefined, path);
  if (eff !== undefined) return eff;
  return schemaAt(params?.schema, path)?.default;
}

export function hasParams(params: EffectorActionParams | null | undefined) {
  return (
    !!params?.schema?.properties &&
    !!Object.keys(params.schema.properties).length
  );
}

/** `show_labels` → `Show labels`. */
export function humanize(key: string): string {
  const words = key.replace(/[_-]+/g, ' ').trim();
  return words ? words[0].toUpperCase() + words.slice(1) : key;
}

/**
 * A parameter's path as the form titles it, joined with " › ": "Direct collaborators ›
 * Enforce direct collaborators", "When it fires › Title". The `on` that holds the
 * transitions is left out, as the form shows each transition as its own panel.
 */
export function paramLabel(
  schema: ParamSchema | null | undefined,
  path: string,
): string {
  const keys = split(path);
  const parts: string[] = [];
  keys.forEach((key, i) => {
    const sub = keys.slice(0, i + 1).join('.');
    const s = schemaAt(schema, sub);
    if (sub === 'on' && !s?.title && keys.length > 2) return;
    const transition =
      i === 1 && keys[0] === 'on' ? TRANSITION_LABELS[key] : undefined;
    parts.push(s?.title ?? transition ?? humanize(key));
  });
  return parts.join(' › ');
}

// ── The form's layout ─────────────────────────────────────────────────────────────────
//
// The rule builder shows the top-level parameters as one panel and each `on.<transition>`
// object as its own collapsible panel (action-parameters.md, "Per-transition parameters"),
// showing only the panels that can happen for the rule.

/** Lifecycle order of the `on.<transition>` convention, for an `on` without `x-ccf-order`. */
export const TRANSITION_ORDER = [
  'activated',
  'repeated',
  'finished',
  'cleared',
  'occurred',
];

/** Titles for transitions whose schema has none. */
export const TRANSITION_LABELS: Record<string, string> = {
  activated: 'When it fires',
  repeated: 'On each reminder',
  finished: 'On the last reminder',
  cleared: 'When it clears',
  occurred: 'When an event happens',
};

export interface ParamField {
  path: string;
  key: string;
  schema: ParamSchema;
}

export interface ParamSection {
  path: string;
  /** '' for the panel's own fields; a nested object's title otherwise. */
  title: string;
  description?: string;
  /** 0 for the panel's own fields, 1 for its objects, and so on. */
  depth: number;
  fields: ParamField[];
}

export interface ParamPanel {
  /** '' for the top-level panel, `on.<transition>` for a transition. */
  path: string;
  title: string;
  description?: string;
  /** Set on the `on.<transition>` panels. */
  transition?: string;
  sections: ParamSection[];
}

const isObjectSchema = (s: ParamSchema) =>
  s.type === 'object' || (!s.type && !!s.properties);

/**
 * An object's properties in display order: those `x-ccf-order` lists (else `fallback`),
 * in that order, then the others by name. JSON objects don't keep key order (the API
 * stores schemas as jsonb), so the declared order is the only one to trust.
 */
export function orderedProperties(
  s: ParamSchema,
  fallback: readonly string[] = [],
): [string, ParamSchema][] {
  const props = s.properties ?? {};
  const order = s['x-ccf-order'] ?? fallback;
  const listed = [...new Set(order)].filter((k) => k in props);
  const rest = Object.keys(props)
    .filter((k) => !listed.includes(k))
    .sort((a, b) => a.localeCompare(b));
  return [...listed, ...rest].map((k) => [k, props[k]]);
}

/** An object's fields as sections: its own fields, then each nested object's, depth first. */
function sectionsOf(
  s: ParamSchema,
  path: string,
  title: string,
  depth: number,
  skip?: (key: string) => boolean,
): ParamSection[] {
  const entries = orderedProperties(
    s,
    path === 'on' ? TRANSITION_ORDER : [],
  ).filter(([k]) => !skip?.(k));
  const out: ParamSection[] = [
    {
      path,
      title,
      description: depth ? s.description : undefined,
      depth,
      fields: entries
        .filter(([, v]) => !isObjectSchema(v))
        .map(([k, v]) => ({ path: joinPath(path, k), key: k, schema: v })),
    },
  ];
  for (const [k, v] of entries) {
    if (!isObjectSchema(v)) continue;
    out.push(
      ...sectionsOf(v, joinPath(path, k), v.title ?? humanize(k), depth + 1),
    );
  }
  return out.filter((sec) => sec.fields.length);
}

/**
 * The schema as panels: the top-level parameters ("Appearance", or the root's title, when
 * there are transitions), then one panel per `on.<transition>` object in `x-ccf-order`
 * (else lifecycle) order. A schema without `on` is one panel.
 */
export function paramPanels(
  schema: ParamSchema | null | undefined,
): ParamPanel[] {
  if (!schema) return [];
  const on = schema.properties?.on;
  const hasOn = !!on && isObjectSchema(on);
  const panels: ParamPanel[] = [];
  const root: ParamPanel = {
    path: '',
    title: schema.title ?? (hasOn ? 'Appearance' : ''),
    description: schema.description,
    sections: sectionsOf(schema, '', '', 0, (k) => hasOn && k === 'on'),
  };
  if (hasOn) {
    // Fields directly under `on` (not a transition) stay with the top-level ones.
    const loose = orderedProperties(on, TRANSITION_ORDER).filter(
      ([, v]) => !isObjectSchema(v),
    );
    if (loose.length) {
      root.sections.push({
        path: 'on',
        title: on.title ?? humanize('on'),
        description: on.description,
        depth: 1,
        fields: loose.map(([k, v]) => ({
          path: joinPath('on', k),
          key: k,
          schema: v,
        })),
      });
    }
  }
  if (root.sections.length) panels.push(root);
  if (!hasOn) return panels;
  for (const [k, v] of orderedProperties(on, TRANSITION_ORDER)) {
    if (!isObjectSchema(v)) continue;
    const path = joinPath('on', k);
    panels.push({
      path,
      title: v.title ?? TRANSITION_LABELS[k] ?? humanize(k),
      description: v.description,
      transition: k,
      sections: sectionsOf(v, path, '', 0),
    });
  }
  return panels;
}

export const panelFields = (panel: ParamPanel): ParamField[] =>
  panel.sections.flatMap((s) => s.fields);

/** The path of `name` next to `path` (`on.repeated.text`, `reply` → `on.repeated.reply`). */
function siblingPath(path: string, name: string): string {
  const i = path.lastIndexOf('.');
  return i < 0 ? name : `${path.slice(0, i)}.${name}`;
}

/** A field's value as the action would use it: the rule's, else the effective default. */
export function effectiveValue(
  actionParams: EffectorActionParams | null | undefined,
  params: Params | null | undefined,
  path: string,
): unknown {
  const v = getPath(params, path);
  return v !== undefined ? v : defaultFor(actionParams, path);
}

/**
 * `x-ccf-depends-on`: the field shows only while its sibling toggle is on, or, written
 * `name=value`, while the sibling (an enum) is that value: the rule's value, else the
 * default. Its value is kept either way.
 */
export function isFieldShown(
  actionParams: EffectorActionParams | null | undefined,
  params: Params | null | undefined,
  field: ParamField,
): boolean {
  const dep = field.schema['x-ccf-depends-on'];
  if (!dep) return true;
  const eq = dep.indexOf('=');
  const name = eq < 0 ? dep : dep.slice(0, eq);
  const sibling = effectiveValue(
    actionParams,
    params,
    siblingPath(field.path, name),
  );
  return eq < 0 ? Boolean(sibling) : sibling === dep.slice(eq + 1);
}

/** Whether a panel's transition can happen for the rule action. */
export type PanelUse =
  /** It can happen. */
  | 'active'
  /** A repeat transition, and the action has no `repeat`. */
  | 'needs-repeat'
  /** Never, for this kind of rule. */
  | 'unused';

export interface PanelContext {
  /** The rule's kind; undefined when unknown (every panel applies). */
  ruleKind?: RuleKind;
  /** The action's `repeat`; undefined when unknown (repeats may happen). */
  repeat?: string | null;
}

const STATE_TRANSITIONS = ['activated', 'repeated', 'finished', 'cleared'];
const EVENT_TRANSITIONS = ['occurred'];
const REPEAT_TRANSITIONS = ['repeated', 'finished'];

export function panelUse(panel: ParamPanel, ctx: PanelContext): PanelUse {
  const t = panel.transition;
  if (!t) return 'active';
  if (ctx.ruleKind === 'state' && EVENT_TRANSITIONS.includes(t)) {
    return 'unused';
  }
  if (ctx.ruleKind === 'event' && STATE_TRANSITIONS.includes(t)) {
    return 'unused';
  }
  if (
    REPEAT_TRANSITIONS.includes(t) &&
    ctx.repeat !== undefined &&
    !ctx.repeat?.trim()
  ) {
    return 'needs-repeat';
  }
  return 'active';
}

/** Why a panel that can't happen is greyed out. */
export function panelNote(use: PanelUse, ctx: PanelContext): string {
  switch (use) {
    case 'needs-repeat':
      return 'Set Repeat to use this';
    case 'unused':
      return ctx.ruleKind === 'event'
        ? 'Not used by event triggers'
        : 'Not used by state triggers';
    default:
      return '';
  }
}

/** The values the rule sets in a panel. */
export function panelSetCount(
  panel: ParamPanel,
  params: Params | null | undefined,
): number {
  return panelFields(panel).filter((f) => getPath(params, f.path) !== undefined)
    .length;
}

/**
 * A one-line summary of what the rule sets in a panel, for its header: "Reply: off ·
 * custom text"; "Defaults" when it sets nothing.
 */
export function panelSummary(
  panel: ParamPanel,
  actionParams: EffectorActionParams | null | undefined,
  params: Params | null | undefined,
): string {
  const fields = panelFields(panel);
  if (
    fields.length &&
    fields.every((f) => isLocked(actionParams?.locked, f.path))
  ) {
    return 'Locked by the operator';
  }
  const parts: string[] = [];
  for (const f of fields) {
    const v = getPath(params, f.path);
    if (v === undefined) continue;
    const label = f.schema.title || humanize(f.key);
    switch (f.schema.type) {
      case 'boolean':
        parts.push(`${label}: ${v ? 'on' : 'off'}`);
        break;
      case 'string':
        parts.push(
          f.schema.enum?.length
            ? `${label}: ${formatParamValue(v)}`
            : `custom ${humanize(f.key).toLowerCase()}`,
        );
        break;
      case 'array':
        parts.push(
          `${label}: ${Array.isArray(v) && v.length ? v.join(', ') : 'none'}`,
        );
        break;
      default:
        parts.push(`${label}: ${formatParamValue(v)}`);
    }
  }
  return parts.length ? parts.join(' · ') : 'Defaults';
}

// ── Client-side checks (the API checks again on save) ────────────────────────────────

const DEFAULT_MAX_LENGTH = 4096;

/** An error message for a value against its field's schema, or undefined. */
export function checkParamValue(
  schema: ParamSchema,
  value: unknown,
): string | undefined {
  switch (schema.type) {
    case 'string': {
      if (typeof value !== 'string') return 'Must be text.';
      if (schema.enum?.length && !schema.enum.includes(value)) {
        return `Must be one of ${schema.enum.join(', ')}.`;
      }
      const max = schema.maxLength ?? DEFAULT_MAX_LENGTH;
      // Characters (code points), as the API counts them (utf8.RuneCountInString), not
      // UTF-16 units: an emoji is one character.
      if ([...value].length > max) return `At most ${max} characters.`;
      return undefined;
    }
    case 'boolean':
      return typeof value === 'boolean' ? undefined : 'Must be on or off.';
    case 'integer':
      if (typeof value !== 'number' || !Number.isInteger(value)) {
        return 'Must be a whole number.';
      }
      if (schema.minimum != null && value < schema.minimum) {
        return `Must be at least ${schema.minimum}.`;
      }
      if (schema.maximum != null && value > schema.maximum) {
        return `Must be at most ${schema.maximum}.`;
      }
      return undefined;
    case 'array': {
      if (!Array.isArray(value)) return 'Must be a list.';
      const allowed = schema.items?.enum;
      const bad = allowed ? value.filter((v) => !allowed.includes(v)) : [];
      return bad.length ? `Not allowed: ${bad.join(', ')}.` : undefined;
    }
    default:
      return undefined;
  }
}

const NO_PARAMS = 'This action takes no parameters.';
const LOCKED = 'Locked by the operator.';
const UNKNOWN = 'Unknown parameter.';
/** Errors no edit in the form can fix: the value can't be set on this action at all. */
const NOT_TAKEN = new Set([NO_PARAMS, LOCKED, UNKNOWN]);

/** Errors for the set values, keyed by dotted path (without the `params.` prefix). */
export function checkParams(
  actionParams: EffectorActionParams | null | undefined,
  params: Params | null | undefined,
): FieldErrors {
  const errors: FieldErrors = {};
  const schema = actionParams?.schema;
  for (const { path, value } of paramLeaves(params)) {
    if (!schema) {
      errors[path] = NO_PARAMS;
      continue;
    }
    if (isLocked(actionParams?.locked, path)) {
      errors[path] = LOCKED;
      continue;
    }
    const field = schemaAt(schema, path);
    if (!field) {
      errors[path] = UNKNOWN;
      continue;
    }
    const msg = checkParamValue(field, value);
    if (msg) errors[path] = msg;
  }
  return errors;
}

/** The values another action can take: unknown and locked fields dropped. */
export function pruneParams(
  actionParams: EffectorActionParams | null | undefined,
  params: Params | null | undefined,
): Params {
  let out: Params = { ...(params ?? {}) };
  const errors = checkParams(actionParams, params);
  for (const [path, msg] of Object.entries(errors)) {
    // Keep values the user can still fix in the form; drop what the action can't take.
    if (NOT_TAKEN.has(msg)) out = unsetPath(out, path);
  }
  return out;
}
