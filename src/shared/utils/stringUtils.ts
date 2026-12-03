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
