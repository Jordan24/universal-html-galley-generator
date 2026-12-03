import { escapeHtml } from './stringUtils';

const ORCID_ID_PATTERN = /(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/i;

/**
 * Extracts a canonical 16-character ORCID identifier (e.g. "0000-0002-8891-7440")
 * from a bare ID or full ORCID URL.
 */
export function extractOrcidId(input: string | null | undefined): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  const match = trimmed.match(ORCID_ID_PATTERN);
  if (!match) return null;

  return match[1].toUpperCase();
}

/**
 * Validates the ISO 7064 11,2 checksum digit of a 16-character ORCID iD.
 */
export function isValidOrcidChecksum(orcidId: string): boolean {
  const digits = orcidId.replace(/-/g, '').toUpperCase();
  if (!/^\d{15}[\dX]$/.test(digits)) return false;

  let total = 0;
  for (let i = 0; i < 15; i++) {
    total = (total + parseInt(digits[i], 10)) * 2;
  }
  const remainder = total % 11;
  const result = (12 - remainder) % 11;
  const expectedCheckDigit = result === 10 ? 'X' : String(result);

  return digits[15] === expectedCheckDigit;
}

/**
 * Normalizes any valid ORCID ID or URL into canonical "https://orcid.org/XXXX-XXXX-XXXX-XXXX" form.
 * Returns null if the input does not contain a valid ORCID identifier.
 */
export function normalizeOrcidUrl(input: string | null | undefined): string | null {
  const id = extractOrcidId(input);
  if (!id) return null;
  if (!isValidOrcidChecksum(id)) return null;
  return `https://orcid.org/${id}`;
}

/**
 * Normalizes an author name for fuzzy matching across DOM, PDF, and API responses.
 */
export function normalizeAuthorName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Renders the standard green-and-white ORCID iD inline SVG icon matching OJS orcidProfile markup.
 */
export function buildOrcidSvgMarkup(): string {
  return `<svg class="orcid_icon" viewBox="0 0 256 256" aria-hidden="true"><path class="st0" fill="#A6CE39" d="M256,128c0,70.7-57.3,128-128,128C57.3,256,0,198.7,0,128C0,57.3,57.3,0,128,0C198.7,0,256,57.3,256,128z"></path><g><path class="st1" fill="#FFFFFF" d="M86.3,186.2H70.9V79.1h15.4v48.4V186.2z"></path><path class="st1" fill="#FFFFFF" d="M108.9,79.1h41.6c39.6,0,57,28.3,57,53.6c0,27.5-21.5,53.6-56.8,53.6h-41.8V79.1z M124.3,172.4h24.5c34.9,0,42.9-26.5,42.9-39.7c0-21.5-13.7-39.7-43.7-39.7h-23.7V172.4z"></path><path class="st1" fill="#FFFFFF" d="M88.7,56.8c0,5.5-4.5,10.1-10.1,10.1c-5.6,0-10.1-4.6-10.1-10.1c0-5.6,4.5-10.1,10.1-10.1C84.2,46.7,88.7,51.3,88.7,56.8z"></path></g></svg>`;
}

/**
 * Renders the inline green ORCID icon anchor placed next to an author's name (OJS .orcidImage format).
 */
export function buildOrcidIconLinkHtml(orcidUrl: string, authorName?: string): string {
  const safeUrl = escapeHtml(orcidUrl);
  const label = authorName ? `ORCID profile for ${authorName}` : 'ORCID profile';
  return `<a class="orcidImage" href="${safeUrl}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(label)}">${buildOrcidSvgMarkup()}</a>`;
}

/**
 * Renders the expandable author details ORCID block (OJS .article-details-author-orcid format).
 */
export function buildOrcidDetailsBlockHtml(orcidUrl: string): string {
  const safeUrl = escapeHtml(orcidUrl);
  return `<div class="article-details-author-orcid"><a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${buildOrcidSvgMarkup()} ${safeUrl}</a></div>`;
}
