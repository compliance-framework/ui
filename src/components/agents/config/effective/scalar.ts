// Kinds of inline scalar editors on the Effective view (R69).
export type ScalarKind =
  | 'text'
  | 'cron'
  | 'duration'
  | 'bool'
  | 'verbosity'
  | 'protocol'
  /** A non-negative integer (max_concurrency). */
  | 'count'
  /** Effector vocabularies (API types.go OnClearValues / OnStaleValues). */
  | 'on_clear'
  | 'on_stale';
