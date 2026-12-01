import { shallowRef } from 'vue';
import type { RuleInput, RulePreview } from '@/types/effectors';
import { useEffectorRequest } from './request';
import { PREVIEW_STOP_PATHS, RULE_REQUEST_STOP_PATHS } from './stopPaths';
import { fieldErrorsOf, errorMessage, type FieldErrors } from './errors';
import { normalizeAction } from './useRuleActions';

// POST /api/rules/preview: a dry run of a rule as written. Validated like a create, so a 422
// carries the same field errors.
export function useRulePreview() {
  const req = useEffectorRequest<RulePreview>(
    'POST',
    PREVIEW_STOP_PATHS,
    RULE_REQUEST_STOP_PATHS,
  );
  const preview = shallowRef<RulePreview | undefined>();
  const fieldErrors = shallowRef<FieldErrors>({});
  const message = shallowRef<string | undefined>();

  async function runPreview(
    input: RuleInput,
  ): Promise<RulePreview | undefined> {
    fieldErrors.value = {};
    message.value = undefined;
    try {
      preview.value = await req.run('/api/rules/preview', {
        data: { ...input, actions: (input.actions ?? []).map(normalizeAction) },
      });
      return preview.value;
    } catch (error) {
      preview.value = undefined;
      const fields = fieldErrorsOf(error);
      if (fields) fieldErrors.value = fields;
      else message.value = errorMessage(error, 'Preview failed.');
      return undefined;
    }
  }

  function reset() {
    preview.value = undefined;
    fieldErrors.value = {};
    message.value = undefined;
  }

  return {
    preview,
    fieldErrors,
    message,
    isLoading: req.isLoading,
    runPreview,
    reset,
  };
}
