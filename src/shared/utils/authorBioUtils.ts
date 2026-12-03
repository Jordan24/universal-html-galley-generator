import { escapeHtml, stripTags } from './stringUtils';

const BLOCK_HTML_START_PATTERN = /^\s*<(?:p|div|ul|ol|blockquote)\b/i;

/**
 * Builds the OJS Health Sciences Bio toggle button placed inside `.article-details-author`.
 */
export function buildAuthorBioButtonHtml(modalId: string): string {
  const safeModalId = escapeHtml(modalId);
  return `<button type="button" class="article-details-bio-toggle" data-toggle="modal" data-target="#${safeModalId}">Bio</button>`;
}

/**
 * Builds the OJS Health Sciences Bootstrap biography modal matching published OJS galleys.
 */
export function buildAuthorBioModalHtml(
  modalId: string,
  titleId: string,
  authorName: string,
  bioHtml: string
): string {
  const safeModalId = escapeHtml(modalId);
  const safeTitleId = escapeHtml(titleId);
  const safeAuthorName = escapeHtml(authorName);
  const bodyContent = formatBioModalBodyHtml(bioHtml);

  return `<div class="modal fade" id="${safeModalId}" tabindex="-1" role="dialog" aria-labelledby="${safeTitleId}" aria-hidden="true">
  <div class="modal-dialog" role="document">
    <div class="modal-content">
      <div class="modal-header">
        <div class="modal-title" id="${safeTitleId}">${safeAuthorName}</div>
        <button type="button" class="close" data-dismiss="modal" aria-label="Close">
          <span aria-hidden="true">&times;</span>
        </button>
      </div>
      <div class="modal-body">
        ${bodyContent}
      </div>
    </div>
  </div>
</div>`;
}

/**
 * Formats a bio HTML fragment safely for insertion inside Bootstrap `.modal-body`.
 */
export function formatBioModalBodyHtml(bioHtml: string): string {
  const sanitized = sanitizeBioHtml(bioHtml);
  if (!sanitized) return '';
  if (BLOCK_HTML_START_PATTERN.test(sanitized)) {
    return sanitized;
  }
  return `<p>${sanitized}</p>`;
}

/**
 * Converts plain text entered by a user into safe paragraph HTML.
 */
export function formatPlainTextBioToHtml(plainText: string): string {
  const normalized = plainText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return '';

  return normalized
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br>')}</p>`)
    .join('\n');
}

/**
 * Extracts clean human-readable plain text from bio HTML for editing in a textarea.
 */
export function extractBioPlainText(bioHtml: string | undefined): string {
  if (!bioHtml) return '';
  const withBreaks = bioHtml
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n');
  return decodeHtmlEntities(stripTags(withBreaks)).replace(/[ \t]+/g, ' ').trim();
}

/**
 * Strips script/iframe/style tags and inline event handlers from bio HTML.
 */
export function sanitizeBioHtml(html: string): string {
  if (!html) return '';
  return html
    .replace(/<(?:script|iframe|object|embed|style)\b[^>]*>[\s\S]*?<\/(?:script|iframe|object|embed|style)>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href\s*=\s*["'])\s*javascript:[^"']*(["'])/gi, '$1#$2')
    .trim();
}

/**
 * Decodes common HTML entities for plain-text comparison and display.
 */
export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}
