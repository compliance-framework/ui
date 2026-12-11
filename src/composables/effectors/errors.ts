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

/**
 * The field errors of a 422, or of a 409 that names fields, or undefined for any other
 * failure. A 409 that only carries `body` is a message.
 */
export function fieldErrorsOf(error: unknown): FieldErrors | undefined {
  const status = statusOf(error);
  if (status !== 422 && status !== 409) return undefined;
  const errors = errorsOf(error);
  if (!errors) return undefined;
  if (status === 409 && !Object.keys(errors).some((k) => k !== 'body')) {
    return undefined;
  }
  return Object.fromEntries(
    Object.entries(errors).map(([k, v]) => [k, String(v)]),
  );
}

/** A copy of `errors` without `keys`; the same object when none of them is there. */
export function withoutFieldErrors(
  errors: FieldErrors,
  keys: Iterable<string>,
): FieldErrors {
  const drop = [...keys].filter((k) => k in errors);
  if (!drop.length) return errors;
  return Object.fromEntries(
    Object.entries(errors).filter(([k]) => !drop.includes(k)),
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

const ACTION_KEY = /^actions\[(\d+)\](.*)$/;

/** The action an `actions[i]…` key belongs to (`i`), or undefined for any other key. */
export function actionIndexOf(key: string): number | undefined {
  const m = ACTION_KEY.exec(key);
  return m ? Number(m[1]) : undefined;
}

/**
 * `errors` after action `removed` is taken out of the list: its own `actions[removed]…`
 * errors go, and those of the actions after it move up a row (`actions[2].x` becomes
 * `actions[1].x`), so each stays on its action. Other keys are kept.
 */
export function withoutActionErrors(
  errors: FieldErrors,
  removed: number,
): FieldErrors {
  const next: FieldErrors = {};
  for (const [key, msg] of Object.entries(errors)) {
    const m = ACTION_KEY.exec(key);
    if (!m) {
      next[key] = msg;
      continue;
    }
    const i = Number(m[1]);
    if (i < removed) next[key] = msg;
    else if (i > removed) next[`actions[${i - 1}]${m[2]}`] = msg;
  }
  return next;
}
