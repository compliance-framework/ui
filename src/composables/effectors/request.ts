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

/** The API's largest page (service.PaginationConfig): list routes default to 50. */
export const MAX_PAGE_SIZE = 100;

/** A paginated list response (service.ListResponse), after the interceptor camelCases it. */
interface ListEnvelope {
  data?: unknown;
  totalPages?: number;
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

  async function send(
    url: string,
    options: EffectorRequestOptions,
  ): Promise<unknown> {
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
    return result?.data?.value;
  }

  async function run(
    url: string,
    options: EffectorRequestOptions = {},
  ): Promise<T | undefined> {
    return ((await send(url, options)) as DataResponse<T> | undefined)?.data;
  }

  /**
   * Every item of a paginated list route (T is the item array): requests the pages in
   * order at the largest page size until `totalPages`, so callers never see a first page
   * as the whole list.
   */
  async function runAllPages(
    url: string,
    options: EffectorRequestOptions = {},
  ): Promise<T> {
    const items: unknown[] = [];
    for (let page = 1; ; page++) {
      const body = (await send(url, {
        ...options,
        params: { ...options.params, page, limit: MAX_PAGE_SIZE },
      })) as ListEnvelope | undefined;
      const data = Array.isArray(body?.data) ? body.data : [];
      items.push(...data);
      if (!data.length || page >= (body?.totalPages ?? 1)) break;
    }
    return items as T;
  }

  return { run, runAllPages, isLoading: api.isLoading, error: api.error };
}
