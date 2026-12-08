import { describe, expect, it } from 'vitest';
import { AxiosHeaders } from 'axios';
import {
  decamelizeKeys,
  decamelizeKeysExcept,
} from '@/composables/axios/caseKeys';

const body = {
  maxRepeats: 2,
  params: { show_labels: false, on: { repeated: { replyText: 'x' } } },
  actions: [
    {
      maxRepeats: 1,
      params: { showLabels: true, nestedKey: { innerKey: 1 } },
    },
  ],
};

describe('request key conversion', () => {
  it('decamelizeKeys kebab-cases every key', () => {
    const headers = new AxiosHeaders();
    const out = JSON.parse(decamelizeKeys(body, headers));
    expect(out['max-repeats']).toBe(2);
    expect(out.params.on.repeated).toEqual({ 'reply-text': 'x' });
    expect(out.actions[0].params).toHaveProperty('show-labels');
    expect(headers.get('Content-Type')).toBe('application/json');
  });

  it('decamelizeKeysExcept leaves the children of stop paths verbatim', () => {
    const headers = new AxiosHeaders();
    const transform = decamelizeKeysExcept(['params', 'actions.params']);
    const out = JSON.parse(transform(body, headers));
    expect(out).toEqual({
      'max-repeats': 2,
      params: { show_labels: false, on: { repeated: { replyText: 'x' } } },
      actions: [
        {
          'max-repeats': 1,
          params: { showLabels: true, nestedKey: { innerKey: 1 } },
        },
      ],
    });
    expect(headers.get('Content-Type')).toBe('application/json');
  });
});
