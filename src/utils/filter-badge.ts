import type { FilterBadge } from '@/stores/filters';

// Mirrors the API's badge validation (compliance-framework/api docs/filter-badges.md) so
// the form can explain a bad value before the API rejects it with a 400.

export const DEFAULT_BADGE_LABEL = 'compliance';
export const BADGE_LABEL_MAX = 64;
export const BADGE_SLUG_MAX = 63;

// Lowercase ASCII letters and digits, separated by single hyphens.
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/;

export const DEFAULT_FILTER_BADGE: FilterBadge = {
  enabled: false,
  label: DEFAULT_BADGE_LABEL,
  slug: null,
};

/** The label error, or null when the label is valid. */
export function badgeLabelError(label: string): string | null {
  const trimmed = label.trim();
  const length = Array.from(trimmed).length;
  if (length === 0) return 'Enter a label.';
  if (length > BADGE_LABEL_MAX) {
    return `Use at most ${BADGE_LABEL_MAX} characters.`;
  }
  if (CONTROL_CHARS.test(trimmed)) return 'Remove control characters.';
  return null;
}

/** The slug error, or null when the slug is valid. A null slug is valid on its own. */
export function badgeSlugError(slug: string | null): string | null {
  if (slug === null) return null;
  if (slug.length > BADGE_SLUG_MAX) {
    return `Use at most ${BADGE_SLUG_MAX} characters.`;
  }
  if (!SLUG_PATTERN.test(slug)) {
    return 'Use lowercase letters and digits, separated by single hyphens.';
  }
  return null;
}

export interface FilterBadgeErrors {
  label: string | null;
  slug: string | null;
}

export function filterBadgeErrors(badge: FilterBadge): FilterBadgeErrors {
  return {
    label: badgeLabelError(badge.label),
    slug:
      badge.enabled && badge.slug === null
        ? 'A published badge needs a URL slug.'
        : badgeSlugError(badge.slug),
  };
}

export function isFilterBadgeValid(badge: FilterBadge): boolean {
  const errors = filterBadgeErrors(badge);
  return !errors.label && !errors.slug;
}

/** The settings to send: the label trimmed, an empty slug as null. */
export function normalizeFilterBadge(badge: FilterBadge): FilterBadge {
  const slug = badge.slug?.trim() ?? '';
  return {
    enabled: badge.enabled,
    label: badge.label.trim(),
    slug: slug === '' ? null : slug,
  };
}

/** Whether two settings are the same once normalized: saving them changes nothing. */
export function sameFilterBadge(a: FilterBadge, b: FilterBadge): boolean {
  const left = normalizeFilterBadge(a);
  const right = normalizeFilterBadge(b);
  return (
    left.enabled === right.enabled &&
    left.label === right.label &&
    left.slug === right.slug
  );
}

/** A slug suggested from the filter's name, or null when the name has no usable text. */
export function suggestBadgeSlug(name: string): string | null {
  const slug = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, BADGE_SLUG_MAX)
    .replace(/^-+|-+$/g, '');
  return slug === '' ? null : slug;
}

/** The path of a slug's anonymous badge, relative to the API's origin. */
export function publicBadgePath(slug: string): string {
  return `/api/public/badges/${slug}.svg`;
}

/**
 * The anonymous badge URL for a slug. An empty API URL means the API is served from the
 * UI's own origin (behind the same ingress or the dev proxy).
 */
export function publicBadgeUrl(
  apiUrl: string,
  slug: string,
  origin: string = window.location.origin,
): string {
  const base = (apiUrl || origin).replace(/\/+$/, '');
  return `${base}${publicBadgePath(slug)}`;
}

/** A Markdown image embed for a README. */
export function badgeMarkdown(label: string, url: string): string {
  const alt = label.replace(/[[\]\\]/g, '\\$&');
  return `![${alt}](${url})`;
}

/**
 * Whether saving turned `after` into a published badge whose embed is new to the user:
 * it was not published before, or its slug or label changed (and so its URL or
 * Markdown).
 */
export function badgeNewlyPublished(
  before: FilterBadge | null | undefined,
  after: FilterBadge | null | undefined,
): boolean {
  if (!after?.enabled || !after.slug) return false;
  return (
    !before?.enabled ||
    before.slug !== after.slug ||
    before.label !== after.label
  );
}
