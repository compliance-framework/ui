import type { EffectorAction } from '@/types/effectors';
import type { FieldErrors } from '@/composables/effectors';
import { checkIdentity, isDuration, type RuleActionDraft } from './drafts';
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
  }
  const durationMsg =
    'Use a number and a unit (s, m, h, d), such as 24h or 7d.';
  if (!isDuration(draft.delay)) errors.delay = durationMsg;
  if (!isDuration(draft.repeat)) errors.repeat = durationMsg;
  if (draft.maxRepeats != null && draft.maxRepeats < 0) {
    errors['max-repeats'] = 'Must not be negative.';
  } else if (draft.maxRepeats && !draft.repeat.trim()) {
    errors['max-repeats'] = 'Max repeats needs repeat.';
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
