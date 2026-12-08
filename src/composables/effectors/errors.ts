import { isAxiosError } from 'axios';

// Error bodies from the effector routes are `{"errors": {...}}`. A 422 carries field errors
// keyed by path (`trigger.when`, `actions[0].target.identity`, `max-repeats`); anything else
// carries `body`. Error responses bypass the camelCase interceptor, so keys are as sent.

export type FieldErrors = Record<string, string>;

function errorsOf(error: unknown): Record<string, unknown> | undefined {
  if (!isAxiosError(error)) return undefined;
  const data = error.response?.data as
    { errors?: Record<string, unknown> } | undefined;
  return data?.errors && typeof data.errors === 'object'
    ? data.errors
    : undefined;
}

export function statusOf(error: unknown): number | undefined {
  return isAxiosError(error) ? error.response?.status : undefined;
}

/** The field errors of a 422, or undefined for any other failure. */
export function fieldErrorsOf(error: unknown): FieldErrors | undefined {
  if (statusOf(error) !== 422) return undefined;
  const errors = errorsOf(error);
  if (!errors) return undefined;
  return Object.fromEntries(
    Object.entries(errors).map(([k, v]) => [k, String(v)]),
  );
}

/** A one-line message for a failed request. */
export function errorMessage(error: unknown, fallback: string): string {
  const errors = errorsOf(error);
  if (errors) {
    if (typeof errors.body === 'string' && errors.body) return errors.body;
    const parts = Object.entries(errors).map(([k, v]) => `${k}: ${String(v)}`);
    if (parts.length) return parts.join('; ');
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

/**
 * Field errors under a prefix, with the prefix removed: `actions[0].` turns
 * `actions[0].target.identity` into `target.identity`.
 */
export function scopedFieldErrors(
  errors: FieldErrors | undefined,
  prefix: string,
): FieldErrors {
  if (!errors) return {};
  return Object.fromEntries(
    Object.entries(errors)
      .filter(([k]) => k.startsWith(prefix))
      .map(([k, v]) => [k.slice(prefix.length), v]),
  );
}
