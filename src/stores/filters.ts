import { type Filter } from '@/parsers/labelfilter.ts';
import type { Control, SystemComponent } from '@/oscal';

// "manual" for user-made filters, "scope-policy" for the automatic per-policy filters an
// SSP creates from its scope.
export type FilterOrigin = 'manual' | 'scope-policy';

// A saved filter's public compliance badge. The API renders it at
// /api/public/badges/{slug}.svg while `enabled` is true; `enabled` needs a slug. A slug
// stays reserved while the badge is disabled.
export interface FilterBadge {
  enabled: boolean;
  label: string;
  slug: string | null;
}

export interface Dashboard {
  id?: string;
  uuid?: string;
  name: string;
  sspId?: string | null;
  // The effective expression every evaluation uses. For a filter that follows its SSP's
  // scope it is `scopeBase AND <scope>`, rewritten by the API whenever the scope changes.
  filter: Filter;
  // Set when the filter follows its SSP's scope: the user's own expression.
  scopeBase?: Filter | null;
  // Absent from APIs older than scope-following filters.
  origin?: FilterOrigin;
  // Absent from APIs older than filter badges. On update, a supplied badge replaces the
  // stored settings (omitted fields take the defaults); omitted keeps them.
  badge?: FilterBadge;
  controls: Control[];
  components: SystemComponent[];
}

/** Used for creating a Dashboard: controls and components passed as arrays of IDs */
export interface DashboardCreate extends Omit<
  Dashboard,
  'controls' | 'components'
> {
  controls: string[];
  components: string[];
  // Make the filter follow its SSP's scope (`filter` becomes its scopeBase); false stops
  // a following filter from following. Needs `sspId` and a non-empty scope.
  followSspScope?: boolean;
}
