import type {
  Effect,
  EffectorAction,
  EffectorTargetScheme,
  ParamSchema,
  RuleSource,
} from '@/types/effectors';

// The evidence source as GET /api/rules/sources declares it (after camelCasing; field names
// are values and stay verbatim).
export const evidenceSource: RuleSource = {
  name: 'evidence',
  description: 'Evidence streams.',
  kinds: ['state'],
  authzResource: 'evidence',
  subject: 'Subject',
  variables: [
    { name: 'subject', type: 'Subject', description: 'The subject.' },
    { name: 'now', type: 'timestamp', description: 'The evaluation time.' },
  ],
  types: [
    {
      name: 'Subject',
      description: 'An evidence stream.',
      fields: [
        { name: 'id', type: 'string', description: 'The stream UUID.' },
        { name: 'title', type: 'string', description: 'Title.' },
        { name: 'status', type: 'string', description: 'Status.' },
        { name: 'labels', type: 'map(string, string)', description: 'Labels.' },
        {
          name: 'expires',
          type: 'timestamp',
          optional: true,
          description: 'Expiry.',
        },
        {
          name: 'review_deadline',
          type: 'timestamp',
          optional: true,
          description: 'A snake_case field.',
        },
        {
          name: 'components',
          type: 'list(Component)',
          description: 'Components.',
        },
      ],
    },
    {
      name: 'Component',
      description: 'A component.',
      fields: [
        { name: 'id', type: 'string', description: 'UUID.' },
        { name: 'title', type: 'string', description: 'Title.' },
        {
          name: 'labels',
          type: 'map(string, string)',
          description: 'Identity labels.',
        },
      ],
    },
  ],
  events: [],
  functions: [],
  extensions: ['strings', 'lists', 'math'],
};

export const effect: Effect = {
  id: 'e1',
  ruleId: 'r1',
  ruleActionId: 'a1',
  agent: 'ag',
  effectorAction: 'notify-platform',
  target: 'slack-channel:#platform',
  state: 'active',
  generation: 4,
  transition: 'updated',
  repeatCount: 0,
  activeSince: '2026-01-01T00:00:00Z',
  applied: { generation: 3, status: 'applied', at: '2026-01-01T00:00:00Z' },
  held: true,
  subjects: [
    { id: 's1', matchedSince: '2026-01-01T00:00:00Z' },
    { id: 's2', matchedSince: '2026-01-01T00:00:00Z' },
  ],
  createdAt: '',
  updatedAt: '',
};

export const slackAction: EffectorAction = {
  agent: 'agent-notify',
  agentName: 'platform-notify',
  name: 'notify-platform',
  description: 'Short alert to platform channels',
  plugin: 'slack',
  effect: 'notify',
  ruleKinds: ['state', 'event'],
  targets: { include: ['slack-channel:#platform-*'], exclude: [] },
  targetSchemes: [
    {
      name: 'slack-channel',
      valuePattern: '#[a-z0-9_-]+',
      description: 'channel name with #',
      example: 'slack-channel:#platform',
    },
  ],
  publishTargets: false,
  supportsExceptions: false,
  observations: [],
  fresh: true,
  instances: 1,
};

export const githubAction: EffectorAction = {
  ...slackAction,
  agent: 'agent-github',
  agentName: 'platform-github',
  name: 'apply-branch-baseline',
  description: 'Re-apply the branch protection baseline',
  plugin: 'github-settings',
  effect: 'remediate-apply',
  ruleKinds: ['state'],
  targets: { include: ['github-repo:github.com/acme/*'], exclude: [] },
  targetSchemes: [
    {
      name: 'github-repo',
      valuePattern: 'github\\.com/[^/]+/[^/]+',
      description: 'host/owner/repo',
      example: 'github-repo:github.com/acme/repo-1',
    },
  ],
  fresh: false,
};

// ── Action parameters (as GET /api/effector-actions returns them: keys verbatim) ──────

const variables = [
  { name: '.Rule', description: "The rule's name" },
  { name: '.Subject.Title', description: "The subject's title" },
];

const template = (title: string, def: string, description?: string) => ({
  type: 'string',
  format: 'template',
  title,
  default: def,
  ...(description ? { description } : {}),
  'x-ccf-variables': variables,
});

const reply = (description: string, def: string): ParamSchema => ({
  type: 'object',
  additionalProperties: false,
  'x-ccf-order': ['reply', 'text'],
  // Key order scrambled on purpose: jsonb doesn't keep it, x-ccf-order does.
  properties: {
    text: { ...template('Reply text', def), 'x-ccf-depends-on': 'reply' },
    reply: { type: 'boolean', title: 'Reply', default: true, description },
  },
});

/**
 * Every construct of the schema subset, shaped like the Slack plugin's schema: top-level
 * appearance fields, and everything done on a transition under `on.<transition>`.
 */
export const slackParamsSchema: ParamSchema = {
  type: 'object',
  additionalProperties: false,
  'x-ccf-order': ['layout', 'show_labels', 'on'],
  properties: {
    on: {
      type: 'object',
      title: 'What happens in Slack',
      'x-ccf-order': [
        'activated',
        'repeated',
        'finished',
        'cleared',
        'occurred',
      ],
      properties: {
        cleared: {
          type: 'object',
          title: 'When it clears',
          description: 'Marks the message resolved and replies in its thread',
          'x-ccf-order': ['resolve', 'reply', 'text'],
          properties: {
            text: {
              ...template('Reply text', 'No longer matching.'),
              'x-ccf-depends-on': 'reply',
            },
            resolve: { type: 'boolean', title: 'Resolve', default: true },
            reply: { type: 'boolean', title: 'Reply', default: true },
          },
        },
        occurred: {
          type: 'object',
          title: 'When an event happens',
          'x-ccf-order': ['text'],
          properties: {
            text: template('Text', '{{.Rule}}: {{.Subject.Title}}'),
          },
        },
        repeated: {
          ...reply('Reply on a repeat', 'Reminder {{.RepeatCount}}'),
          title: 'On each reminder',
          description: 'Replies in the thread of every open message',
        },
        activated: {
          type: 'object',
          title: 'When it fires',
          description: 'Posts one message per subject that starts matching',
          'x-ccf-order': ['style', 'title', 'text'],
          properties: {
            text: template('Text', '{{.Subject.Title}}'),
            title: template(
              'Title',
              '{{.Rule}}',
              'The message title (Go text/template)',
            ),
            style: {
              type: 'string',
              enum: ['neutral', 'good', 'bad', 'warning'],
              title: 'Style',
              default: 'neutral',
            },
          },
        },
        // No title: the form falls back to the transition's label.
        finished: reply('Reply on the last repeat', 'Last reminder'),
      },
    },
    max_lines: { type: 'integer', minimum: 1, maximum: 20, default: 5 },
    footer: { type: 'string', title: 'Footer', maxLength: 10 },
    show_labels: {
      type: 'boolean',
      title: 'Show labels',
      default: true,
      description: "List the subject's labels",
    },
    mentions: {
      type: 'array',
      title: 'Mentions',
      items: { type: 'string', enum: ['here', 'channel', 'owner'] },
      default: ['owner'],
    },
    layout: {
      type: 'string',
      enum: ['short', 'detailed'],
      title: 'Layout',
      default: 'detailed',
      description: 'One line per subject, or details',
    },
  },
};

const slackEffectiveDefaults = {
  layout: 'detailed',
  show_labels: true,
  max_lines: 5,
  mentions: ['owner'],
  on: {
    activated: {
      style: 'neutral',
      title: '{{.Rule}}',
      text: '{{.Subject.Title}}',
    },
    repeated: { reply: true, text: 'Reminder {{.RepeatCount}}' },
    finished: { reply: true, text: 'Last reminder' },
    cleared: { resolve: true, reply: true, text: 'No longer matching.' },
    occurred: { text: '{{.Rule}}: {{.Subject.Title}}' },
  },
};

// ── Target schemes: one plugin declaring three, actions accepting one each ──────────

const channelScheme: EffectorTargetScheme = {
  name: 'slack-channel',
  valuePattern: '^(#[a-z0-9._-]{1,80}|C[A-Z0-9]{8,})$',
  description: 'A Slack channel, by #name or by channel ID',
  example: 'slack-channel:#platform-alerts',
};
const handleScheme: EffectorTargetScheme = {
  name: 'slack-handle',
  valuePattern: '^[a-z0-9._-]{1,80}$',
  description: 'A Slack username',
  example: 'slack-handle:alice',
};
const userScheme: EffectorTargetScheme = {
  name: 'slack-user',
  valuePattern: '^[UW][A-Z0-9]{8,}$',
  description: 'A Slack member ID',
  example: 'slack-user:U0123ABCDE',
};

/** Accepts slack-channel only; the operator locks `layout` to short. */
export const notifyChannel: EffectorAction = {
  ...slackAction,
  name: 'notify-channel',
  description: 'Short alert to a ccf channel',
  targets: { include: ['slack-channel:#ccf-*'], exclude: [] },
  targetSchemes: [channelScheme, userScheme, handleScheme],
  acceptedSchemes: [channelScheme],
  params: {
    schema: slackParamsSchema,
    defaults: { layout: 'short' },
    locked: ['layout'],
    effectiveDefaults: { ...slackEffectiveDefaults, layout: 'short' },
  },
};

/** Accepts slack-handle only; nothing locked. */
export const notifyOwner: EffectorAction = {
  ...slackAction,
  name: 'notify-owner',
  description: 'DM the owner',
  targets: { include: ['slack-handle:*'], exclude: [] },
  targetSchemes: [channelScheme, userScheme, handleScheme],
  acceptedSchemes: [handleScheme],
  params: {
    schema: slackParamsSchema,
    defaults: { layout: 'detailed' },
    locked: [],
    effectiveDefaults: { ...slackEffectiveDefaults, layout: 'detailed' },
  },
};
