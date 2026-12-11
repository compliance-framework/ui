import type { EffectorAction } from '@/types/effectors';
import type { FieldErrors } from '@/composables/effectors';
import {
  checkIdentity,
  constantIdentities,
  isDuration,
  type RuleActionDraft,
} from './drafts';
import { checkParams } from './params';

/** Client-side checks of a rule action, keyed like the API's field errors. */
export function validateActionDraft(
  draft: RuleActionDraft,
  action?: EffectorAction,
): FieldErrors {
  const errors: FieldErrors = {};
  if (!draft.agent) errors['effector.agent'] = 'Pick an effector.';
  if (!draft.action) errors['effector.action'] = 'Pick an effector action.';
  if (draft.targetMode === 'identity') {
    const msg = checkIdentity(draft.identity, action);
    if (msg) errors['target.identity'] = msg;
  } else if (!draft.expr.trim()) {
    errors['target.expr'] = 'Enter a target expression.';
  } else {
    // An expression that is only string literals always returns them: check each like a
    // fixed identity.
    for (const identity of constantIdentities(draft.expr) ?? []) {
      const msg = checkIdentity(identity, action);
      if (msg) {
        errors['target.expr'] = `${JSON.stringify(identity)}: ${msg}`;
        break;
      }
    }
  }
  const durationMsg =
    'Use a number and a unit (s, m, h, d), such as 24h or 7d.';
  if (!isDuration(draft.delay)) errors.delay = durationMsg;
  if (!isDuration(draft.repeat)) errors.repeat = durationMsg;
  if (draft.maxRepeats != null && draft.maxRepeats < 0) {
    errors['max-repeats'] = 'Must not be negative.';
  } else if (draft.maxRepeats && !draft.repeat.trim()) {
    errors['max-repeats'] = 'Set Repeat to use Max repeats.';
  }
  // Parameters are checked only against a registered action; the API checks them anyway.
  if (action) {
    for (const [path, msg] of Object.entries(
      checkParams(action.params, draft.params),
    )) {
      errors[`params.${path}`] = msg;
    }
  }
  return errors;
}

/**
 * Client-side check of an agent's webhook base URL: absolute http(s), with a host, and
 * no query, fragment or user info. Returns an error message, or undefined.
 */
export function checkBaseUrl(value: string): string | undefined {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return 'Enter an absolute URL, such as https://agent.example.com.';
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return 'Use an http or https URL.';
  }
  if (!url.hostname) return 'The URL needs a host.';
  if (url.username || url.password) {
    return "Don't put a user name or password in the URL.";
  }
  // `?` and `#` count even when empty: the API refuses them too.
  if (url.search || value.includes('?')) return 'Remove the query (?…).';
  if (url.hash || value.includes('#')) return 'Remove the fragment (#…).';
  return undefined;
}
