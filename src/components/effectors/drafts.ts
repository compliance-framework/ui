// Form models for the rule editor and the pure conversions to and from the API shapes.
import type {
  EffectorAction,
  EffectorTargetScheme,
  Rule,
  RuleAction,
  RuleActionInput,
  RuleActionParams,
  RuleActionStatus,
  RuleInput,
} from '@/types/effectors';

export interface RuleFormModel {
  name: string;
  description: string;
  enabled: boolean;
  source: string;
  when: string;
  for: string;
}

export type TargetMode = 'identity' | 'expr';

/** A rule action being written; `id` is set once the API has it. */
export interface RuleActionDraft {
  id?: string;
  agent: string;
  agentName?: string;
  action: string;
  targetMode: TargetMode;
  identity: string;
  expr: string;
  delay: string;
  repeat: string;
  maxRepeats: number | null;
  /** Only the parameter values the rule sets (keys verbatim). */
  params: RuleActionParams;
  status?: RuleActionStatus;
}

export function emptyRuleForm(source = 'evidence'): RuleFormModel {
  return {
    name: '',
    description: '',
    enabled: true,
    source,
    when: '',
    for: '',
  };
}

export function ruleFormFrom(rule: Rule): RuleFormModel {
  return {
    name: rule.name,
    description: rule.description ?? '',
    enabled: rule.enabled,
    source: rule.trigger.source,
    when: rule.trigger.when ?? '',
    for: rule.trigger.for ?? '',
  };
}

export function emptyActionDraft(): RuleActionDraft {
  return {
    agent: '',
    action: '',
    targetMode: 'identity',
    identity: '',
    expr: '',
    delay: '',
    repeat: '',
    maxRepeats: null,
    params: {},
  };
}

export function draftFromAction(action: RuleAction): RuleActionDraft {
  const expr = action.target.expr ?? '';
  return {
    id: action.id,
    agent: action.effector.agent,
    agentName: action.effector.agentName,
    action: action.effector.action,
    targetMode: expr ? 'expr' : 'identity',
    identity: action.target.identity ?? '',
    expr,
    delay: action.delay ?? '',
    repeat: action.repeat ?? '',
    maxRepeats: action.maxRepeats ?? null,
    params: action.params ?? {},
    status: action.status,
  };
}

export function actionInputFrom(draft: RuleActionDraft): RuleActionInput {
  return {
    effector: { agent: draft.agent, action: draft.action },
    target:
      draft.targetMode === 'expr'
        ? { expr: draft.expr }
        : { identity: draft.identity },
    delay: draft.delay,
    repeat: draft.repeat,
    maxRepeats: draft.maxRepeats ?? undefined,
    params: draft.params,
  };
}

export function ruleInputFrom(
  form: RuleFormModel,
  actions: RuleActionDraft[] = [],
): RuleInput {
  return {
    name: form.name.trim(),
    description: form.description,
    enabled: form.enabled,
    trigger: {
      source: form.source,
      when: form.when,
      ...(form.for.trim() ? { for: form.for.trim() } : {}),
    },
    actions: actions.map(actionInputFrom),
  };
}

const DURATION = /^(?:\d+d)?(?:\d+(?:\.\d+)?(?:ns|us|µs|ms|s|m|h))*$/;

/** Go-style durations plus days (`15m`, `24h`, `7d`, `1d12h`); empty is allowed. */
export function isDuration(value: string): boolean {
  const v = value.trim();
  return v === '' || (DURATION.test(v) && /\d/.test(v));
}

const SCHEME = /^[a-z][a-z0-9-]*$/;

/**
 * The schemes a rule can pick for an action: the plugin's schemes that appear in the action's
 * `targets.include` (the API's `accepted-schemes`), or every declared scheme from older APIs.
 */
export function acceptedSchemes(
  action?: EffectorAction,
): EffectorTargetScheme[] {
  if (!action) return [];
  return action.acceptedSchemes ?? action.targetSchemes;
}

/** The accepted target scheme an identity names, if any. */
export function schemeOf(
  identity: string,
  action?: EffectorAction,
): EffectorTargetScheme | undefined {
  const scheme = identity.split(':', 1)[0];
  return acceptedSchemes(action).find((s) => s.name === scheme);
}

/** `scheme:value` split at the first ':'; no ':' means no scheme yet. */
export function splitIdentity(identity: string): {
  scheme: string;
  value: string;
} {
  const idx = identity.indexOf(':');
  return idx < 0
    ? { scheme: '', value: identity }
    : { scheme: identity.slice(0, idx), value: identity.slice(idx + 1) };
}

/**
 * A target pattern's glob as a RegExp, as the API compiles it (pkg/effector/targets): `*`
 * any run except '/', `**` any run, `?` one character except '/', `\` escapes.
 */
export function globRegExp(glob: string): RegExp {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '\\' && i + 1 < glob.length) {
      re += glob[++i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    } else if (c === '*' && glob[i + 1] === '*') {
      re += '.*';
      i++;
    } else if (c === '*') {
      re += '[^/]*';
    } else if (c === '?') {
      re += '[^/]';
    } else {
      re += c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${re}$`);
}

/** Whether a `scheme:glob` target pattern matches an identity. */
export function patternMatches(pattern: string, identity: string): boolean {
  const p = splitIdentity(pattern);
  const id = splitIdentity(identity);
  if (!p.scheme || p.scheme !== id.scheme) return false;
  return globRegExp(p.value).test(id.value);
}

/**
 * Client-side check of a fixed identity: `scheme:value` syntax, a scheme the action
 * accepts, the scheme's `value-pattern` (RE2, anchored; JS RegExp covers the common subset,
 * and the API checks again) and the action's include/exclude patterns. Returns an error
 * message, or undefined when it passes.
 */
export function checkIdentity(
  identity: string,
  action?: EffectorAction,
): string | undefined {
  const value = identity.trim();
  if (!value) return 'Enter a target identity.';
  const idx = value.indexOf(':');
  if (idx <= 0) return 'Use scheme:value, for example slack-channel:#platform.';
  const scheme = value.slice(0, idx);
  const rest = value.slice(idx + 1);
  if (!SCHEME.test(scheme)) return `"${scheme}" is not a valid scheme name.`;
  if (!rest) return 'The value after the scheme is empty.';
  if (!action) return undefined;
  const declared = schemeOf(value, action);
  if (!declared) {
    const names = acceptedSchemes(action)
      .map((s) => s.name)
      .join(', ');
    return `${action.name} doesn't accept the ${scheme} scheme${names ? ` (accepts ${names})` : ''}.`;
  }
  if (declared.valuePattern) {
    let re: RegExp | undefined;
    try {
      re = new RegExp(`^(?:${declared.valuePattern})$`);
    } catch {
      re = undefined; // Not expressible in JS: leave it to the API.
    }
    if (re && !re.test(rest)) return schemeValueHint(declared);
  }
  const { include, exclude } = action.targets;
  if (include.length && !include.some((p) => patternMatches(p, value))) {
    return `${action.name} only targets ${include.join(', ')}.`;
  }
  const excluded = exclude.find((p) => patternMatches(p, value));
  if (excluded) return `${action.name} excludes ${excluded}.`;
  return undefined;
}

// ── Constant target expressions ──────────────────────────────────────────────────────

const ESCAPES: Record<string, string> = {
  n: '\n',
  r: '\r',
  t: '\t',
  '\\': '\\',
  '"': '"',
  "'": "'",
  '`': '`',
  '?': '?',
};

/**
 * Reads a CEL string literal (single or double quotes, simple escapes) at `pos`; returns
 * its value and the position after it, or undefined for anything else (raw, triple-quoted
 * or bytes literals, numeric escapes), which is then not treated as a constant.
 */
function readString(
  src: string,
  pos: number,
): { value: string; end: number } | undefined {
  const quote = src[pos];
  if (quote !== '"' && quote !== "'") return undefined;
  if (src.startsWith(quote.repeat(3), pos)) return undefined;
  let value = '';
  for (let i = pos + 1; i < src.length; i++) {
    const c = src[i];
    if (c === quote) return { value, end: i + 1 };
    if (c === '\n') return undefined;
    if (c === '\\') {
      const e = ESCAPES[src[i + 1]];
      if (e === undefined) return undefined;
      value += e;
      i++;
    } else {
      value += c;
    }
  }
  return undefined;
}

function skipSpace(src: string, pos: number): number {
  while (pos < src.length && /\s/.test(src[pos])) pos++;
  return pos;
}

/**
 * The identities a constant target expression always returns: a single string literal
 * (`"slack-channel:#ops"`) or a list of them (`["a:b", 'c:d']`). Undefined for any other
 * expression, whose values are only known when it runs (the preview shows them).
 */
export function constantIdentities(expr: string): string[] | undefined {
  const src = expr.trim();
  if (!src) return undefined;
  const single = readString(src, 0);
  if (single) return single.end === src.length ? [single.value] : undefined;
  if (src[0] !== '[' || src[src.length - 1] !== ']') return undefined;
  const out: string[] = [];
  let pos = skipSpace(src, 1);
  while (src[pos] !== ']') {
    const item = readString(src, pos);
    if (!item) return undefined;
    out.push(item.value);
    pos = skipSpace(src, item.end);
    if (src[pos] === ',') pos = skipSpace(src, pos + 1);
    else if (src[pos] !== ']') return undefined;
  }
  return pos === src.length - 1 && out.length ? out : undefined;
}

/**
 * What a scheme's value should be, from its description and example: "Enter a Slack
 * username, e.g. alice." (the pattern itself is shown as a hint next to the field).
 */
export function schemeValueHint(scheme: EffectorTargetScheme): string {
  const d = scheme.description?.trim().replace(/\.$/, '');
  // "A Slack username" reads as the object of "Enter"; other descriptions follow the
  // scheme's name.
  const what = !d
    ? `a valid ${scheme.name} value`
    : /^(a|an|the)\s/i.test(d)
      ? d[0].toLowerCase() + d.slice(1)
      : `a ${scheme.name} value (${d})`;
  const example = scheme.example ? splitIdentity(scheme.example).value : '';
  return `Enter ${what}${example ? `, e.g. ${example}` : ''}.`;
}

/** A target glob made concrete for a placeholder: `#ccf-*` → `#ccf-alerts`. */
function sampleOfGlob(glob: string): string {
  return glob.replace(/\\(.)|\*+|\?/g, (m, escaped?: string) =>
    escaped !== undefined ? escaped : m === '?' ? 'x' : 'alerts',
  );
}

/**
 * An example identity for an action's scheme that the action accepts: the scheme's
 * example when the action's `targets.include` allows it, else one made from the first
 * include pattern for the scheme. Undefined when the action has neither.
 */
export function placeholderIdentity(
  action: EffectorAction | undefined,
  scheme: string | undefined,
): string | undefined {
  if (!action || !scheme) return undefined;
  const example = acceptedSchemes(action).find(
    (s) => s.name === scheme,
  )?.example;
  const include = action.targets.include.filter(
    (p) => splitIdentity(p).scheme === scheme,
  );
  if (!include.length) return example;
  if (example && include.some((p) => patternMatches(p, example))) {
    return example;
  }
  return `${scheme}:${sampleOfGlob(splitIdentity(include[0]).value)}`;
}

/** A short description of an action's target: the identity or the expression. */
export function targetSummary(draft: {
  targetMode: TargetMode;
  identity: string;
  expr: string;
}): string {
  return draft.targetMode === 'expr' ? draft.expr : draft.identity;
}
