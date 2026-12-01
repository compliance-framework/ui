import type { Effect, EffectorAction, RuleSource } from '@/types/effectors';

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
