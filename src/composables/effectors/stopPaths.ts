// Response paths (original kebab-case keys, envelope included; array items are transparent)
// whose children must keep their keys: subject documents, plugin refs and link maps are
// user- or plugin-defined, so `team_owner` or `review_deadline` must not become camelCase.

const EFFECT_DOCUMENT = [
  'trigger.subjects.document',
  'trigger.event.document',
  'applied.refs',
  'links',
  'action.params',
];

/** POST /api/rules/preview. */
export const PREVIEW_STOP_PATHS: readonly string[] = [
  'data.subjects.document',
  ...EFFECT_DOCUMENT.map((p) => `data.actions.targets.effect.${p}`),
];

/** GET /api/effects/{id}. */
export const EFFECT_STOP_PATHS: readonly string[] = [
  'data.applied.refs',
  ...EFFECT_DOCUMENT.map((p) => `data.document.effect.${p}`),
];

/** GET /api/rules/{id}/effects. */
export const EFFECT_LIST_STOP_PATHS: readonly string[] = ['data.applied.refs'];

// Effector action parameters (action-parameters.md) are plugin-defined objects: property
// names like `show_labels`, schema keywords like `x-ccf-variables` and `additionalProperties`.
// They keep their keys in both directions.

/** GET /api/rules, GET/POST/PUT /api/rules/{id}: each action's `params`. */
export const RULE_STOP_PATHS: readonly string[] = ['data.actions.params'];

/** POST/PUT /api/rules/{id}/actions[/{actionId}]. */
export const RULE_ACTION_STOP_PATHS: readonly string[] = ['data.params'];

/** GET /api/effector-actions: the parameter schema, operator defaults and their merge. */
export const EFFECTOR_ACTION_STOP_PATHS: readonly string[] = [
  'data.params.schema',
  'data.params.defaults',
  'data.params.effective-defaults',
];

/** Request bodies (camelCase keys as written): POST /api/rules and the preview. */
export const RULE_REQUEST_STOP_PATHS: readonly string[] = ['actions.params'];

/** Request bodies: one rule action. */
export const RULE_ACTION_REQUEST_STOP_PATHS: readonly string[] = ['params'];
