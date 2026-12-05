import type { RuleSource } from '@/types/effectors';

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
