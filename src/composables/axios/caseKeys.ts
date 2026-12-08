import type { AxiosHeaders } from 'axios';
import { default as _decamelizeKeys } from 'decamelize-keys';

// Request-body key conversion, kept free of stores and router so specs can use the real thing.
//
// `decamelizeKeys` kebab-cases every key (`maxRepeats` → `max-repeats`), which is right for
// OSCAL and the effector routes. Some bodies carry user- or plugin-defined objects whose keys
// are data, not field names (an effector action's `params`: `show_labels`, `on.repeated`).
// `decamelizeKeysExcept(stopPaths)` converts everything except the children of the given
// paths. Paths are dot-paths of the keys as the caller wrote them (camelCase), array items
// are transparent (`actions.params` covers every action), and the key at a stop path is
// itself still converted (`params` stays `params`).

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const decamelizeKeys = (data: any, headers: AxiosHeaders) => {
  // Enforce Content-Type header for JSON data
  headers.set('Content-Type', 'application/json');

  return JSON.stringify(_decamelizeKeys(data, { separator: '-', deep: true }));
};

/** A `transformRequest` that kebab-cases keys except below `stopPaths`. */
function decamelizeKeysExcept(stopPaths: readonly string[]) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data: any, headers: AxiosHeaders) => {
    headers.set('Content-Type', 'application/json');
    return JSON.stringify(
      _decamelizeKeys(data, {
        separator: '-',
        deep: true,
        stopPaths: [...stopPaths],
      }),
    );
  };
}

// JSON body WITHOUT key transformation, for opaque documents whose keys must be sent verbatim
// (e.g. agent config overlays: snake_case `policy_data`, plugin names and config keys).
// It sets Content-Type explicitly: with a custom transformRequest axios no longer sets it,
// and a bare JSON.stringify would go out as text/plain (agent remote-config design R13).
const jsonBody = (data: unknown, headers: AxiosHeaders) => {
  headers.set('Content-Type', 'application/json');
  return JSON.stringify(data);
};

export { decamelizeKeys, decamelizeKeysExcept, jsonBody };
