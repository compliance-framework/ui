// Display helpers shared by the effector components.
import type { Effect } from '@/types/effectors';

export function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString();
}

/** "3m ago", "2h ago", "5d ago" relative to `now`. */
export function formatAge(value?: string | null, now = Date.now()): string {
  if (!value) return '—';
  const t = new Date(value).getTime();
  if (Number.isNaN(t)) return '—';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

/** The first 8 characters of a UUID, for compact display. */
export function shortId(id?: string | null): string {
  return id ? id.slice(0, 8) : '—';
}

/** The effector reported the instance's current generation as applied. */
export function isUpToDate(effect: Effect): boolean {
  const a = effect.applied;
  return !!a && a.generation === effect.generation && a.status === 'applied';
}

/**
 * An instance's generation against what the effector last reported (the API's applied
 * generation is the last reported one, failed reports included): "up to date", or
 * "generation 4, last reported 3 (applied)".
 */
export function generationSummary(effect: Effect): string {
  if (isUpToDate(effect)) return 'up to date';
  const a = effect.applied;
  return a
    ? `generation ${effect.generation}, last reported ${a.generation} (${a.status})`
    : `generation ${effect.generation}, not reported`;
}

/** Whether the instance looks settled but the effector's last report failed. */
export function settledButFailed(effect: Effect): boolean {
  return (
    (effect.state === 'finished' || effect.state === 'active') &&
    effect.applied?.status === 'failed'
  );
}

/** The warning next to the state of an instance `settledButFailed`. */
export function failedReportNote(effect: Effect): string {
  const state = effect.state === 'finished' ? 'Finished' : 'Active';
  return `${state}, but the effector's last report failed: nothing may have been applied.`;
}
