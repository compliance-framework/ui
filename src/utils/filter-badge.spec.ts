import { describe, expect, it } from 'vitest';
import {
  badgeLabelError,
  badgeNewlyPublished,
  badgeMarkdown,
  badgeSlugError,
  filterBadgeErrors,
  isFilterBadgeValid,
  normalizeFilterBadge,
  publicBadgePath,
  publicBadgeUrl,
  sameFilterBadge,
  suggestBadgeSlug,
} from './filter-badge';

describe('badgeSlugError', () => {
  it.each(['a', 'payments-service', 'p2-prod', 'a'.repeat(63)])(
    'accepts %s',
    (slug) => {
      expect(badgeSlugError(slug)).toBeNull();
    },
  );

  it.each([
    '',
    'Payments',
    'pay--ments',
    '-payments',
    'payments-',
    'pay_ments',
    'pay ments',
    'paymënts',
    'a'.repeat(64),
  ])('rejects %j', (slug) => {
    expect(badgeSlugError(slug)).not.toBeNull();
  });

  it('accepts no slug', () => {
    expect(badgeSlugError(null)).toBeNull();
  });
});

describe('badgeLabelError', () => {
  it('counts code points after trimming', () => {
    expect(badgeLabelError(`  ${'é'.repeat(64)}  `)).toBeNull();
    expect(badgeLabelError('🔒'.repeat(64))).toBeNull();
    expect(badgeLabelError('a'.repeat(65))).not.toBeNull();
  });

  it('rejects an empty label and control characters', () => {
    expect(badgeLabelError('   ')).not.toBeNull();
    expect(badgeLabelError('comp\tliance')).not.toBeNull();
    expect(badgeLabelError('comp\u0085liance')).not.toBeNull();
  });
});

describe('filterBadgeErrors', () => {
  it('requires a slug to publish', () => {
    expect(
      filterBadgeErrors({ enabled: true, label: 'compliance', slug: null })
        .slug,
    ).toMatch(/needs a URL slug/);
    expect(
      isFilterBadgeValid({ enabled: false, label: 'compliance', slug: null }),
    ).toBe(true);
    expect(
      isFilterBadgeValid({ enabled: true, label: 'compliance', slug: 'api' }),
    ).toBe(true);
  });
});

describe('normalizeFilterBadge and sameFilterBadge', () => {
  it('trims the label and turns an empty slug into null', () => {
    expect(
      normalizeFilterBadge({ enabled: false, label: ' soc 2 ', slug: '' }),
    ).toEqual({ enabled: false, label: 'soc 2', slug: null });
  });

  it('compares normalized settings', () => {
    const saved = { enabled: true, label: 'compliance', slug: 'api' };
    expect(sameFilterBadge({ ...saved, label: 'compliance ' }, saved)).toBe(
      true,
    );
    expect(sameFilterBadge({ ...saved, enabled: false }, saved)).toBe(false);
    expect(sameFilterBadge({ ...saved, slug: 'api-2' }, saved)).toBe(false);
  });
});

describe('suggestBadgeSlug', () => {
  it('turns a filter name into a valid slug', () => {
    expect(suggestBadgeSlug('Payments Service (prod)')).toBe(
      'payments-service-prod',
    );
    expect(suggestBadgeSlug('Café — EU')).toBe('cafe-eu');
    const long = suggestBadgeSlug(`${'a'.repeat(62)} b`)!;
    expect(badgeSlugError(long)).toBeNull();
  });

  it('gives no slug for a name without letters or digits', () => {
    expect(suggestBadgeSlug('—')).toBeNull();
  });
});

describe('publicBadgePath', () => {
  it('gives the anonymous badge path of a slug', () => {
    expect(publicBadgePath('payments-service')).toBe(
      '/api/public/badges/payments-service.svg',
    );
  });
});

describe('publicBadgeUrl and badgeMarkdown', () => {
  it('builds the anonymous URL from the API URL, or the UI origin', () => {
    expect(publicBadgeUrl('https://api.example.com/', 'api')).toBe(
      'https://api.example.com/api/public/badges/api.svg',
    );
    expect(publicBadgeUrl('', 'api', 'https://ccf.example.com')).toBe(
      'https://ccf.example.com/api/public/badges/api.svg',
    );
  });

  it('escapes the alt text', () => {
    expect(badgeMarkdown('soc [2]', 'https://x/y.svg')).toBe(
      '![soc \\[2\\]](https://x/y.svg)',
    );
  });
});

describe('badgeNewlyPublished', () => {
  const live = { enabled: true, label: 'compliance', slug: 'payments' };

  it('is true when a save publishes the badge', () => {
    expect(badgeNewlyPublished({ ...live, enabled: false }, live)).toBe(true);
    expect(badgeNewlyPublished(undefined, live)).toBe(true);
  });

  it('is true when the slug or label of a published badge changes', () => {
    expect(badgeNewlyPublished(live, { ...live, slug: 'payments-eu' })).toBe(
      true,
    );
    expect(badgeNewlyPublished(live, { ...live, label: 'soc 2' })).toBe(true);
  });

  it('is false when nothing about the published badge changes', () => {
    expect(badgeNewlyPublished(live, { ...live })).toBe(false);
  });

  it('is false when the badge is not published after the save', () => {
    expect(badgeNewlyPublished(live, { ...live, enabled: false })).toBe(false);
    expect(badgeNewlyPublished(live, undefined)).toBe(false);
    expect(badgeNewlyPublished(null, { ...live, slug: null })).toBe(false);
  });
});
