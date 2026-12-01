import type { Method } from 'axios';
import {
  decamelizeKeys,
  decamelizeKeysExcept,
  useDataApi,
} from '@/composables/axios';
import type { DataResponse } from '@/stores/types';

// Shared plumbing for the effector routes (rules, effects, effector actions, an agent's
// effector side). These routes speak kebab-case JSON wrapped in `{data: …}`:
//   - requests go through `decamelizeKeys` (it produces kebab-case, which is right here),
//     except below the `requestStopPaths` given (an action's `params` are plugin-defined);
//   - responses are camelCased by the interceptor, except below the `stopPaths` given, so
//     user-defined keys (labels, subject documents, refs) arrive verbatim.
//
// Each call site gets its own `useDataApi` instance: useAxios aborts an instance's previous
// request when a new one starts, so independent requests must not share one.

export interface EffectorRequestOptions {
  data?: unknown;
  params?: Record<string, string | number | boolean | undefined>;
}

export function useEffectorRequest<T>(
  method: Method,
  stopPaths?: readonly string[],
  requestStopPaths?: readonly string[],
) {
  const transform = requestStopPaths?.length
    ? decamelizeKeysExcept(requestStopPaths)
    : decamelizeKeys;
  const api = useDataApi<T>(
    null,
    {
      method,
      ...(stopPaths?.length ? { camelcaseStopPaths: stopPaths } : {}),
    },
    { immediate: false },
  );

  async function run(
    url: string,
    options: EffectorRequestOptions = {},
  ): Promise<T | undefined> {
    const params = options.params
      ? Object.fromEntries(
          Object.entries(options.params).filter(
            ([, v]) => v !== undefined && v !== '',
          ),
        )
      : undefined;
    const result = await api.execute(url, {
      ...(options.data !== undefined
        ? { data: options.data, transformRequest: [transform] }
        : {}),
      ...(params ? { params } : {}),
    });
    return (result?.data?.value as DataResponse<T> | undefined)?.data;
  }

  return { run, isLoading: api.isLoading, error: api.error };
}
