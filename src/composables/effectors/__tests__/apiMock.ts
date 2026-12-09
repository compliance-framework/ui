// A stand-in for `useDataApi` that behaves like the real client on the wire: request bodies
// go through the transformRequest the composable passed (the real decamelizeKeys or
// decamelizeKeysExcept), and the
// canned server body is camelCased with the composable's `camelcaseStopPaths`, exactly as
// the response interceptor does.
//
// Usage: vi.mock('@/composables/axios', () => import('./apiMock'));
import { shallowRef } from 'vue';
import camelcaseKeys from 'camelcase-keys';
import { AxiosError, AxiosHeaders, type AxiosRequestConfig } from 'axios';

export interface SentRequest {
  method?: string;
  url: string;
  /** The JSON body as sent (after transformRequest), parsed back. */
  body?: unknown;
  params?: Record<string, unknown>;
  stopPaths?: readonly string[];
}

type Response = { status?: number; body: unknown };
// A promise holds the response back (a request still in flight).
type Responder = (req: SentRequest) => Response | Promise<Response>;

export const sent: SentRequest[] = [];
let responder: Responder = () => ({ body: { data: null } });

export function respondWith(fn: Responder) {
  responder = fn;
}

export function resetApiMock() {
  sent.length = 0;
  responder = () => ({ body: { data: null } });
}

// The real request transforms (they have no store or router dependencies).
export {
  decamelizeKeys,
  decamelizeKeysExcept,
  jsonBody,
} from '@/composables/axios/caseKeys';

export function useDataApi<T>(
  url?: string | null,
  config?: AxiosRequestConfig | null,
) {
  const data = shallowRef<T | undefined>();
  const raw = shallowRef<{ data: T } | undefined>();
  const isLoading = shallowRef(false);
  const error = shallowRef<unknown>();

  async function execute(executeUrl?: string, callConfig?: AxiosRequestConfig) {
    const merged = { ...(config ?? {}), ...(callConfig ?? {}) };
    let body: unknown;
    if (merged.data !== undefined) {
      const transforms = merged.transformRequest;
      const fn = Array.isArray(transforms) ? transforms[0] : transforms;
      const payload = fn
        ? fn.call(merged as never, merged.data, new AxiosHeaders())
        : JSON.stringify(merged.data);
      body = JSON.parse(payload as string);
    }
    const req: SentRequest = {
      method: merged.method,
      url: executeUrl ?? url ?? '',
      body,
      params: merged.params,
      stopPaths: merged.camelcaseStopPaths,
    };
    sent.push(req);
    const res = await responder(req);
    const status = res.status ?? 200;
    if (status >= 400) {
      const err = new AxiosError('Request failed', String(status));
      // Error bodies bypass the camelCase interceptor.
      err.response = {
        status,
        data: res.body,
        statusText: '',
        headers: {},
        config: { headers: new AxiosHeaders() },
      };
      error.value = err;
      throw err;
    }
    raw.value = res.body
      ? (camelcaseKeys(res.body as Record<string, unknown>, {
          deep: true,
          ...(merged.camelcaseStopPaths
            ? { stopPaths: [...merged.camelcaseStopPaths] }
            : {}),
        }) as { data: T })
      : undefined;
    data.value = raw.value?.data;
    return { data: raw };
  }

  if (url) void execute(url);

  return { data, isLoading, error, execute };
}
