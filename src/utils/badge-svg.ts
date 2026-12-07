// A port of the API's badge renderer, badge.Render in compliance-framework/api
// internal/badge/badge.go. Keep the two in step: the filter form previews an unsaved
// label with it, next to the server's own render of the saved one, so any difference
// in size, colour or markup shows up as a jump when the filter is saved.

export type BadgeState = 'passing' | 'failing' | 'no evidence' | 'unknown';

export const BADGE_STATES: readonly BadgeState[] = [
  'passing',
  'failing',
  'no evidence',
  'unknown',
];

/** The API bounds the label, and so the rendered width, to 64 code points. */
export const BADGE_RENDER_LABEL_MAX = 64;

const COLOR_LABEL = '#555';
const COLOR_RED = '#e05d44';
const COLOR_GREEN = '#4c1';
const COLOR_GRAY = '#9f9f9f';
const HEIGHT = 20;
const PADDING = 6;
const ASCII_WIDTH = 7;
const WIDE_WIDTH = 12;
const MIN_TEXT_WIDTH = 8;

function stateColor(state: BadgeState): string {
  switch (state) {
    case 'failing':
      return COLOR_RED;
    case 'passing':
      return COLOR_GREEN;
    default:
      return COLOR_GRAY;
  }
}

function stateText(state: BadgeState): string {
  return BADGE_STATES.includes(state) ? state : 'unknown';
}

/** The estimated width of a text at 11px: 7 per ASCII code point, 12 per other. */
function textWidth(text: string): number {
  let width = 0;
  for (const char of text) {
    width += char.codePointAt(0)! < 0x80 ? ASCII_WIDTH : WIDE_WIDTH;
  }
  return Math.max(width, MIN_TEXT_WIDTH);
}

function truncate(text: string, max: number): string {
  const chars = Array.from(text);
  return chars.length <= max ? text : chars.slice(0, max).join('');
}

// Go's xml.EscapeText: the five XML specials as entities, tab, newline and carriage
// return as character references, and code points XML cannot carry as U+FFFD.
function inXmlCharRange(code: number): boolean {
  return (
    code === 0x09 ||
    code === 0x0a ||
    code === 0x0d ||
    (code >= 0x20 && code <= 0xd7ff) ||
    (code >= 0xe000 && code <= 0xfffd) ||
    (code >= 0x10000 && code <= 0x10ffff)
  );
}

const ESCAPES: Record<string, string> = {
  '"': '&#34;',
  "'": '&#39;',
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '\t': '&#x9;',
  '\n': '&#xA;',
  '\r': '&#xD;',
};

export function escapeXml(text: string): string {
  let out = '';
  for (const char of text) {
    const escaped = ESCAPES[char];
    if (escaped !== undefined) {
      out += escaped;
    } else if (!inXmlCharRange(char.codePointAt(0)!)) {
      out += '�';
    } else {
      out += char;
    }
  }
  return out;
}

function renderText(x: number, length: number, escaped: string): string {
  return (
    `<text x="${x}" y="15" fill="#010101" fill-opacity=".3" textLength="${length}" lengthAdjust="spacingAndGlyphs" aria-hidden="true">${escaped}</text>` +
    `<text x="${x}" y="14" textLength="${length}" lengthAdjust="spacingAndGlyphs">${escaped}</text>`
  );
}

/** The badge SVG the API would serve for this label and state. */
export function renderBadgeSvg(label: string, state: BadgeState): string {
  const shown = truncate(label, BADGE_RENDER_LABEL_MAX);
  const value = stateText(state);

  const labelTextWidth = textWidth(shown);
  const valueTextWidth = textWidth(value);
  const labelWidth = labelTextWidth + 2 * PADDING;
  const valueWidth = valueTextWidth + 2 * PADDING;
  const width = labelWidth + valueWidth;
  const title = escapeXml(`${shown}: ${value}`);
  const color = stateColor(state);

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEIGHT}" viewBox="0 0 ${width} ${HEIGHT}" role="img" aria-label="${title}">` +
    `<title>${title}</title>` +
    `<rect width="${width}" height="${HEIGHT}" rx="3" fill="${COLOR_LABEL}"/>` +
    `<rect x="${labelWidth}" width="${valueWidth}" height="${HEIGHT}" rx="3" fill="${color}"/>` +
    `<rect x="${labelWidth}" width="4" height="${HEIGHT}" fill="${color}"/>` +
    '<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">' +
    renderText(Math.floor(labelWidth / 2), labelTextWidth, escapeXml(shown)) +
    renderText(
      labelWidth + Math.floor(valueWidth / 2),
      valueTextWidth,
      escapeXml(value),
    ) +
    '</g></svg>'
  );
}

/**
 * The state a server-rendered badge shows, read from its aria-label ("label: state"),
 * or null when the SVG carries no known state.
 */
export function parseBadgeState(svg: string): BadgeState | null {
  const match = /<svg\b[^>]*\baria-label="([^"]*)"/.exec(svg);
  if (!match) return null;
  const ariaLabel = match[1]!;
  const separator = ariaLabel.lastIndexOf(': ');
  if (separator < 0) return null;
  const state = ariaLabel.slice(separator + 2);
  return (BADGE_STATES as readonly string[]).includes(state)
    ? (state as BadgeState)
    : null;
}

/** An SVG as a data URI for an <img>, where it cannot run scripts. */
export function svgDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
