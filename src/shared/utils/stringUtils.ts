import { consolidateAdjacentAnchors } from './linkifier';

/**
 * Strips all HTML markup tags from a string.
 */
export function stripTags(str: string): string {
  if (!str) return '';
  return str.replace(/<[^>]*>/g, '');
}

/**
 * Escapes common HTML special characters.
 */
export function escapeHtml(str: string): string {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Cleans up and merges adjacent HTML tags (<b>, <i>, <u>, <a>) and normalizes whitespace.
 */
export function cleanUpHtmlTags(html: string): string {
  if (!html) return '';
  const cleaned = html
    .replace(/<\/b>(\s*)<b>/g, '$1')
    .replace(/<\/i>(\s*)<i>/g, '$1')
    .replace(/<\/u>(\s*)<u>/g, '$1')
    .replace(/<\/s>(\s*)<s>/g, '$1')
    .replace(/<\/sup>(\s*)<sup>/g, '$1')
    .replace(/<\/sub>(\s*)<sub>/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  return consolidateAdjacentAnchors(cleaned);
}

export const ABSTRACT_LABEL_PATTERN = /^abstract\b/i;
export const KEYWORDS_LABEL_PATTERN = /^key[\s-]*words\b/i;

/**
 * Returns true if a plain-text line/paragraph starts with a "Keywords" / "Key words" label.
 * Avoids false positives on lowercase mid-sentence line wraps (e.g., "keywords in this study...").
 */
export function isKeywordsPrefix(plainText: string): boolean {
  const trimmed = plainText.trim();
  if (!KEYWORDS_LABEL_PATTERN.test(trimmed)) return false;
  return /^K/.test(trimmed) || /^key[\s-]*words\s*(?:[:.\-–—]|$)/i.test(trimmed);
}

/**
 * Strips a leading label (e.g., "Abstract", "Keywords") and separator punctuation
 * from the start of an inline HTML string while preserving balanced HTML tags.
 */
export function stripLeadingLabel(html: string, labelPattern: RegExp): string {
  if (!html) return '';

  let remaining = html.trimStart();
  const openTagStack: { name: string; raw: string }[] = [];

  while (true) {
    const openMatch = remaining.match(/^<([a-z0-9]+)(?:\s[^>]*)?>\s*/i);
    if (!openMatch) break;
    const tagName = openMatch[1].toLowerCase();
    if (tagName === 'br' || tagName === 'img' || tagName === 'hr') break;
    openTagStack.push({ name: tagName, raw: openMatch[0].trim() });
    remaining = remaining.slice(openMatch[0].length);
  }

  const labelMatch = remaining.match(labelPattern);
  if (!labelMatch) {
    return html.trim();
  }
  remaining = remaining.slice(labelMatch[0].length);

  while (true) {
    const sepMatch = remaining.match(/^[\s:.\-–—]+/);
    if (sepMatch) {
      remaining = remaining.slice(sepMatch[0].length);
      continue;
    }

    const closeMatch = remaining.match(/^<\/([a-z0-9]+)>\s*/i);
    if (closeMatch && openTagStack.length > 0) {
      const closingName = closeMatch[1].toLowerCase();
      const matchIdx = openTagStack.map((t) => t.name).lastIndexOf(closingName);
      if (matchIdx !== -1) {
        openTagStack.splice(matchIdx, 1);
        remaining = remaining.slice(closeMatch[0].length);
        continue;
      }
    }

    break;
  }

  remaining = remaining.trim();
  if (!stripTags(remaining).trim()) {
    return '';
  }

  const prefix = openTagStack.map((t) => t.raw).join('');
  return `${prefix}${remaining}`.trim();
}
