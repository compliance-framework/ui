import { describe, expect, it } from 'vitest';
import {
  escapeXml,
  parseBadgeState,
  renderBadgeSvg,
  svgDataUri,
  type BadgeState,
} from './badge-svg';

// Output of badge.Render in compliance-framework/api internal/badge/badge.go (at
// 5442234), byte for byte. Regenerate these when the Go renderer changes.
const SERVER_OUTPUT: { label: string; state: BadgeState; svg: string }[] = [
  {
    label: 'foobar',
    state: 'passing',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="115" height="20" viewBox="0 0 115 20" role="img" aria-label="foobar: passing"><title>foobar: passing</title><rect width="115" height="20" rx="3" fill="#555"/><rect x="54" width="61" height="20" rx="3" fill="#4c1"/><rect x="54" width="4" height="20" fill="#4c1"/><g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11"><text x="27" y="15" fill="#010101" fill-opacity=".3" textLength="42" lengthAdjust="spacingAndGlyphs" aria-hidden="true">foobar</text><text x="27" y="14" textLength="42" lengthAdjust="spacingAndGlyphs">foobar</text><text x="84" y="15" fill="#010101" fill-opacity=".3" textLength="49" lengthAdjust="spacingAndGlyphs" aria-hidden="true">passing</text><text x="84" y="14" textLength="49" lengthAdjust="spacingAndGlyphs">passing</text></g></svg>',
  },
  {
    label: 'soc 2 <"&\'>',
    state: 'failing',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="150" height="20" viewBox="0 0 150 20" role="img" aria-label="soc 2 &lt;&#34;&amp;&#39;&gt;: failing"><title>soc 2 &lt;&#34;&amp;&#39;&gt;: failing</title><rect width="150" height="20" rx="3" fill="#555"/><rect x="89" width="61" height="20" rx="3" fill="#e05d44"/><rect x="89" width="4" height="20" fill="#e05d44"/><g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11"><text x="44" y="15" fill="#010101" fill-opacity=".3" textLength="77" lengthAdjust="spacingAndGlyphs" aria-hidden="true">soc 2 &lt;&#34;&amp;&#39;&gt;</text><text x="44" y="14" textLength="77" lengthAdjust="spacingAndGlyphs">soc 2 &lt;&#34;&amp;&#39;&gt;</text><text x="119" y="15" fill="#010101" fill-opacity=".3" textLength="49" lengthAdjust="spacingAndGlyphs" aria-hidden="true">failing</text><text x="119" y="14" textLength="49" lengthAdjust="spacingAndGlyphs">failing</text></g></svg>',
  },
  {
    label: 'caf\u00e9 \u2713',
    state: 'no evidence',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="153" height="20" viewBox="0 0 153 20" role="img" aria-label="café ✓: no evidence"><title>café ✓: no evidence</title><rect width="153" height="20" rx="3" fill="#555"/><rect x="64" width="89" height="20" rx="3" fill="#9f9f9f"/><rect x="64" width="4" height="20" fill="#9f9f9f"/><g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11"><text x="32" y="15" fill="#010101" fill-opacity=".3" textLength="52" lengthAdjust="spacingAndGlyphs" aria-hidden="true">café ✓</text><text x="32" y="14" textLength="52" lengthAdjust="spacingAndGlyphs">café ✓</text><text x="108" y="15" fill="#010101" fill-opacity=".3" textLength="77" lengthAdjust="spacingAndGlyphs" aria-hidden="true">no evidence</text><text x="108" y="14" textLength="77" lengthAdjust="spacingAndGlyphs">no evidence</text></g></svg>',
  },
  {
    label: '',
    state: 'unknown',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="81" height="20" viewBox="0 0 81 20" role="img" aria-label=": unknown"><title>: unknown</title><rect width="81" height="20" rx="3" fill="#555"/><rect x="20" width="61" height="20" rx="3" fill="#9f9f9f"/><rect x="20" width="4" height="20" fill="#9f9f9f"/><g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11"><text x="10" y="15" fill="#010101" fill-opacity=".3" textLength="8" lengthAdjust="spacingAndGlyphs" aria-hidden="true"></text><text x="10" y="14" textLength="8" lengthAdjust="spacingAndGlyphs"></text><text x="50" y="15" fill="#010101" fill-opacity=".3" textLength="49" lengthAdjust="spacingAndGlyphs" aria-hidden="true">unknown</text><text x="50" y="14" textLength="49" lengthAdjust="spacingAndGlyphs">unknown</text></g></svg>',
  },
  {
    label: 'a\tb\u0001',
    state: 'passing',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="101" height="20" viewBox="0 0 101 20" role="img" aria-label="a&#x9;b�: passing"><title>a&#x9;b�: passing</title><rect width="101" height="20" rx="3" fill="#555"/><rect x="40" width="61" height="20" rx="3" fill="#4c1"/><rect x="40" width="4" height="20" fill="#4c1"/><g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11"><text x="20" y="15" fill="#010101" fill-opacity=".3" textLength="28" lengthAdjust="spacingAndGlyphs" aria-hidden="true">a&#x9;b�</text><text x="20" y="14" textLength="28" lengthAdjust="spacingAndGlyphs">a&#x9;b�</text><text x="70" y="15" fill="#010101" fill-opacity=".3" textLength="49" lengthAdjust="spacingAndGlyphs" aria-hidden="true">passing</text><text x="70" y="14" textLength="49" lengthAdjust="spacingAndGlyphs">passing</text></g></svg>',
  },
];

describe('renderBadgeSvg', () => {
  it.each(SERVER_OUTPUT)(
    'matches the server for "$label" ($state)',
    ({ label, state, svg }) => {
      expect(renderBadgeSvg(label, state)).toBe(svg);
    },
  );

  it('sizes the known example like the server', () => {
    const svg = renderBadgeSvg('foobar', 'passing');
    expect(svg).toContain('width="115"');
    expect(svg).toContain('<rect width="115" height="20" rx="3" fill="#555"/>');
    expect(svg).toContain(
      '<rect x="54" width="61" height="20" rx="3" fill="#4c1"/>',
    );
  });

  it('truncates the label to 64 code points', () => {
    const long = '😀'.repeat(70);
    const svg = renderBadgeSvg(long, 'passing');
    expect(svg).toContain(`<title>${'😀'.repeat(64)}: passing</title>`);
    // 64 wide code points at 12 each, plus padding.
    expect(svg).toContain(`textLength="${64 * 12}"`);
  });

  it('uses the grey colour for unknown and no evidence', () => {
    expect(renderBadgeSvg('x', 'unknown')).toContain('fill="#9f9f9f"');
    expect(renderBadgeSvg('x', 'no evidence')).toContain('fill="#9f9f9f"');
    expect(renderBadgeSvg('x', 'failing')).toContain('fill="#e05d44"');
  });
});

describe('escapeXml', () => {
  it("escapes like Go's xml.EscapeText", () => {
    expect(escapeXml(`a&b<c>d"e'f`)).toBe('a&amp;b&lt;c&gt;d&#34;e&#39;f');
    expect(escapeXml('\t\n\r')).toBe('&#x9;&#xA;&#xD;');
    expect(escapeXml('a\u0000b\u001fc￿d')).toBe('a�b�c�d');
    expect(escapeXml('\ud800')).toBe('�');
    expect(escapeXml('café 😀')).toBe('café 😀');
  });
});

describe('parseBadgeState', () => {
  it.each(SERVER_OUTPUT)(
    'reads $state from the server SVG',
    ({ svg, state }) => {
      expect(parseBadgeState(svg)).toBe(state);
    },
  );

  it('takes the text after the last ": "', () => {
    expect(parseBadgeState(renderBadgeSvg('a: b: c', 'failing'))).toBe(
      'failing',
    );
  });

  it('returns null without a known state', () => {
    expect(parseBadgeState('<svg xmlns="x"></svg>')).toBeNull();
    expect(parseBadgeState('<svg aria-label="label: maybe"></svg>')).toBeNull();
    expect(parseBadgeState('not svg')).toBeNull();
  });
});

describe('svgDataUri', () => {
  it('encodes the SVG as a data URI', () => {
    expect(svgDataUri('<svg a="#"/>')).toBe(
      'data:image/svg+xml;charset=utf-8,%3Csvg%20a%3D%22%23%22%2F%3E',
    );
  });
});
