// Effectors (phase 1): rules, their actions, previews, effects and the effector side of an
// agent. Hand-written to match the API's kebab-case JSON after the response interceptor
// camelCases it (compliance-framework/api: internal/api/handler/rules.go, rules_preview.go,
// effects.go, effector_actions.go and sdk/types/effector.go).
//
// User-defined keys (labels, subject documents, refs) are kept verbatim through
// `camelcaseStopPaths` in the composables (src/composables/effectors), so they are typed as
// plain records here. The effect document is kept verbatim too, so its type is kebab-case.

export type RuleKind = 'state' | 'event';

/** `ok`, or `degraded` when no fresh instance of the agent registers the effector action. */
export type RuleActionStatus = 'ok' | 'degraded';

export interface RuleTrigger {
  source: string;
  /** Set by the API: `state` for `when` rules (the only kind in phase 1). */
  kind?: RuleKind;
  when: string;
  /** Go-style duration (`30m`, `24h`) or days (`7d`). */
  for?: string;
}

export interface RuleActionEffector {
  /** The agent's ID (a unique active agent's name is accepted on input). */
  agent: string;
  /** Response only. */
  agentName?: string;
  /** The effector action, as the agent registered it. */
  action: string;
}

/** Exactly one of `identity` (fixed) and `expr` (CEL → string or list(string)). */
export interface RuleActionTarget {
  identity?: string;
  expr?: string;
}

/** A rule action as written: POST/PUT /api/rules/{id}/actions, or inline on create. */
export interface RuleActionInput {
  effector: { agent: string; action: string };
  target: RuleActionTarget;
  delay?: string;
  repeat?: string;
  maxRepeats?: number;
  /**
   * Values for the effector action's parameters: only the fields the rule sets, nested as
   * the action's schema declares them. Keys verbatim (never key-converted).
   */
  params?: RuleActionParams;
}

/** A rule action's parameter values (action-parameters.md); keys are the schema's. */
export type RuleActionParams = Record<string, unknown>;

export interface RuleAction {
  id: string;
  effector: RuleActionEffector;
  target: RuleActionTarget;
  delay?: string;
  repeat?: string;
  maxRepeats?: number;
  /** The values the rule set (`{}` when none). Keys verbatim. */
  params?: RuleActionParams;
  status: RuleActionStatus;
  createdAt: string;
  updatedAt: string;
  warnings?: string[];
}

/** An expression that failed at evaluation time, kept per rule (and per action). */
export interface RuleError {
  ruleActionId?: string;
  subjectId: string;
  expression: string;
  error: string;
  count: number;
  firstSeen: string;
  lastSeen: string;
}

export interface Rule {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  trigger: RuleTrigger;
  actions: RuleAction[];
  createdBy?: string;
  createdAt: string;
  updatedBy?: string;
  updatedAt: string;
  /** GET one rule only: recent evaluation errors. */
  errors?: RuleError[];
  /** Create and update only: validator warnings (e.g. unguarded map lookups). */
  warnings?: string[];
}

/** A rule as written: POST /api/rules, PUT /api/rules/{id} (actions ignored), preview. */
export interface RuleInput {
  name: string;
  description: string;
  enabled?: boolean;
  trigger: { source: string; when: string; for?: string };
  actions?: RuleActionInput[];
}

// ── GET /api/rules/sources ────────────────────────────────────────────────────────────

/** A variable or a field with its CEL type (`string`, `list(Prop)`, `map(string, string)`). */
export interface RuleSourceField {
  /** The CEL name, verbatim (e.g. `review_deadline`): it is a value, never camelCased. */
  name: string;
  type: string;
  optional?: boolean;
  description: string;
}

export interface RuleSourceType {
  name: string;
  description: string;
  fields: RuleSourceField[];
}

export interface RuleSourceFunction {
  name: string;
  signature: string;
  description: string;
}

export interface RuleSource {
  name: string;
  description: string;
  kinds: RuleKind[];
  authzResource: string;
  /** The subject's type name, declared in `types`. */
  subject: string;
  variables: RuleSourceField[];
  types: RuleSourceType[];
  events: RuleSourceType[];
  functions: RuleSourceFunction[];
  /** CEL extension libraries enabled for the source (`strings`, `lists`, `math`). */
  extensions: string[];
}

// ── POST /api/rules/preview ───────────────────────────────────────────────────────────

export interface PreviewCost {
  min: number;
  max: number;
}

export interface RulePreviewSubject {
  id: string;
  title: string;
  /** The subject document, keys verbatim. */
  document: Record<string, unknown>;
}

export interface RulePreviewTarget {
  identity: string;
  /** IDs of the matching subjects that resolve to this target. */
  subjects: string[];
  /** False when the effector action's schemes or target patterns reject the identity. */
  allowed: boolean;
  error?: string;
  /** The effect document the effector would get when it activates, keys verbatim. */
  effect?: EffectDocument;
}

export interface RulePreviewAction {
  index: number;
  effector: RuleActionEffector;
  effectorStatus: AgentEffectorStatus;
  status: RuleActionStatus;
  cost?: PreviewCost;
  targets: RulePreviewTarget[];
  targetsTruncated?: boolean;
  /** Matching subjects whose target expression returned nothing. */
  noTarget: number;
}

export interface RulePreviewError {
  subjectId: string;
  /** The action whose target failed; absent for `when`. */
  actionIndex?: number;
  expression: string;
  error: string;
}

export interface RulePreview {
  evaluated: number;
  matched: number;
  truncated?: boolean;
  durationMs: number;
  whenCost: PreviewCost;
  subjects: RulePreviewSubject[];
  actions: RulePreviewAction[];
  errors: RulePreviewError[];
  warnings: string[];
}

// ── Effects ───────────────────────────────────────────────────────────────────────────

/**
 * pending (inside for/delay), active, finished, inactive. `disabled` is a transition (a
 * disabled rule's effects become inactive with transition `disabled`), not a state.
 */
export type EffectState =
  'pending' | 'active' | 'finished' | 'inactive' | (string & {});

/** What the effector last reported for an effect. */
export type AppliedStatus =
  | 'in-progress'
  | 'waiting'
  | 'applied'
  | 'failed'
  | 'dismissed'
  | 'unknown'
  | (string & {});

export interface EffectLink {
  rel: string;
  href: string;
  title?: string;
}

export interface EffectApplied {
  generation: number;
  status: AppliedStatus;
  message?: string;
  links?: EffectLink[];
  /** Plugin-defined references, keys verbatim. */
  refs?: Record<string, unknown>;
  at?: string;
}

export interface EffectSubject {
  id: string;
  matchedSince: string;
  enteredAt?: string;
}

/**
 * A generation whose delivery failed for good: retries ran out after 24h, or the agent
 * answered with something a retry wouldn't change (401, 421 wrong-recipient, 400, 413,
 * 422, 431, ...); `reason` quotes it. The agent gets that generation when it next starts,
 * or when someone re-sends it (POST /api/effects/{id}/redeliver).
 */
export interface EffectDeliveryFailed {
  generation: number;
  at: string;
  reason: string;
}

export interface Effect {
  id: string;
  ruleId: string;
  ruleActionId: string;
  /** The agent's ID. */
  agent: string;
  effectorAction: string;
  target: string;
  state: EffectState;
  generation: number;
  transition?: string;
  repeatCount: number;
  activeSince?: string;
  lastRepeatAt?: string;
  applied?: EffectApplied;
  deliveryFailed?: EffectDeliveryFailed;
  held: boolean;
  subjects: EffectSubject[];
  createdAt: string;
  updatedAt: string;
  /** GET one effect only: the document as it would be delivered now, keys verbatim. */
  document?: EffectorWebhook;
}

// The effect document as the effector receives it (sdk/types/effector.go). The routes that
// carry it (the preview's targets, GET one effect, redeliver) keep it out of the camelCase
// interceptor (stopPaths.ts), so it is shown exactly as delivered: its keys are kebab-case.

/** A subject as the effect document carries it (with its title and document). */
export interface EffectDocumentSubject {
  id: string;
  title?: string;
  'matched-since'?: string;
  'entered-at'?: string;
  url?: string;
  /** The subject document. */
  document?: Record<string, unknown>;
}

export interface EffectDocument {
  id: string;
  generation: number;
  transition: string;
  state: string;
  'active-since'?: string;
  'repeat-count'?: number;
  rule: { id: string; name: string; kind: RuleKind };
  action: {
    'rule-action-id': string;
    'effector-action': string;
    effect: string;
    /** Set when the rule action caps repeats. */
    'max-repeats'?: number;
    /** The values the rule set (`{}` when none). */
    params: RuleActionParams;
  };
  target: { identity: string; scheme: string; value: string };
  trigger: {
    source: string;
    subjects: EffectDocumentSubject[];
    changes?: { entered: string[]; left: string[] };
    event?: {
      type: string;
      'occurred-at': string;
      document?: Record<string, unknown>;
    } | null;
  };
  exceptions: {
    kind: string;
    ref: string;
    expires?: string;
    'risk-id'?: string;
    'poam-id'?: string;
  }[];
  /** Its keys are single words, the same in both casings. */
  applied?: EffectApplied;
  links?: Record<string, string>;
}

export interface EffectorWebhook {
  type: string;
  'agent-id'?: string;
  effect?: EffectDocument;
}

export interface EffectHistoryEntry {
  generation: number;
  transition: string;
  state: string;
  /** Subject IDs that entered with this generation. */
  entered: string[];
  left: string[];
  repeatCount: number;
  at: string;
}

export interface EffectDelivery {
  generation: number;
  webhookId: string;
  attempt: number;
  statusCode?: number;
  error?: string;
  at: string;
}

// ── Effector actions and agents ───────────────────────────────────────────────────────

export interface EffectorTargetScheme {
  name: string;
  /** RE2, anchored. Checked client-side with JS RegExp, which covers the common subset. */
  valuePattern: string;
  description?: string;
  example?: string;
}

/**
 * A parameter schema: the JSON Schema subset an effector plugin declares per capability
 * (action-parameters.md, "The parameter schema"). Keys verbatim, so `x-ccf-variables` and
 * `additionalProperties` keep their names.
 */
export interface ParamSchema {
  type?: 'object' | 'string' | 'boolean' | 'integer' | 'array' | (string & {});
  title?: string;
  description?: string;
  default?: unknown;
  properties?: Record<string, ParamSchema>;
  additionalProperties?: boolean;
  enum?: string[];
  maxLength?: number;
  /** `template`: rendered by the plugin, with `x-ccf-variables`. */
  format?: string;
  minimum?: number;
  maximum?: number;
  items?: ParamSchema;
  'x-ccf-variables'?: { name: string; description?: string }[];
  /** On an object: its properties in display order (others follow, by name). */
  'x-ccf-order'?: string[];
  /**
   * On a field: a sibling boolean, and the form shows the field only while it is on; or
   * `name=value`, and it shows while the sibling (an enum string) is that value.
   */
  'x-ccf-depends-on'?: string;
}

/** What the agent registered for an effector action's parameters. */
export interface EffectorActionParams {
  schema?: ParamSchema | null;
  /** The operator's defaults (agent config `params.defaults`). */
  defaults?: Record<string, unknown> | null;
  /** Dotted paths rules can't set, or `*` for all. */
  locked?: string[] | null;
  /** Schema defaults merged with the operator's defaults. */
  effectiveDefaults?: Record<string, unknown> | null;
}

export interface EffectorAction {
  agent: string;
  agentName: string;
  name: string;
  description?: string;
  plugin: string;
  effect: string;
  ruleKinds: RuleKind[];
  targets: { include: string[]; exclude: string[] };
  targetSchemes: EffectorTargetScheme[];
  /**
   * The schemes the action accepts: declared by the plugin and named in `targets.include`.
   * Absent from older APIs (fall back to `targetSchemes`).
   */
  acceptedSchemes?: EffectorTargetScheme[];
  /** The action's parameters; absent or without a schema when it takes none. */
  params?: EffectorActionParams;
  onClear?: string;
  publishTargets: boolean;
  supportsExceptions: boolean;
  observations: { type: string; kind: string }[];
  /** An instance seen within the stale-after window registers it. */
  fresh: boolean;
  instances: number;
}

export interface EffectorActionFilter {
  agent?: string;
  kind?: RuleKind;
  effect?: string;
  targetScheme?: string;
}

export type AgentEffectorStatus =
  'not-set' | 'pending-verify' | 'ready' | 'failing';

export interface AgentEffectorInstance {
  instanceId: string;
  version?: string;
  revision: number;
  registeredAt: string;
  heartbeatAt?: string;
  /** Seen within the API's InstanceStaleAfter. */
  fresh: boolean;
}

/** An effector action as the agent's freshest instance registered it. */
export interface AgentEffectorAction {
  name: string;
  description?: string;
  plugin: string;
  effect: string;
  ruleKinds: RuleKind[];
  targets: { include: string[]; exclude: string[] };
  targetSchemes: EffectorTargetScheme[];
  onClear?: string;
  fresh: boolean;
}

/** A rule action that uses the agent. */
export interface AgentEffectorRuleAction {
  ruleId: string;
  ruleName: string;
  ruleActionId: string;
  effectorAction: string;
  status: RuleActionStatus;
}

/** GET /api/admin/agents/{id}/effector (effector.AgentEffectorView). */
export interface AgentEffector {
  agent: string;
  agentName: string;
  /** The base URL the admin set; deliveries go to `webhookUrl` under it. */
  baseUrl?: string;
  webhookUrl?: string;
  status: AgentEffectorStatus;
  verifiedAt?: string;
  verifiedKid?: string;
  instances: AgentEffectorInstance[];
  actions: AgentEffectorAction[];
  usedBy: AgentEffectorRuleAction[];
  /**
   * Webhook calls over the last 24 hours: made, accepted by the agent and failed; and,
   * from APIs that report it, effect instances whose last report was `failed`.
   */
  deliveries: {
    attempts: number;
    delivered: number;
    failed: number;
    appliedFailed?: number;
  };
  deliveryKeys?: {
    kid: string;
    alg: string;
    publicKey: string;
    status: string;
  }[];
}

/** A rule that deleting an agent would delete (the 409 on DELETE /api/admin/agents/{id}). */
export interface RuleRef {
  id: string;
  name: string;
}
