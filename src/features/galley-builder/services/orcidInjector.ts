import { AuthorMetadata } from '../../../shared/types/galleyTypes';
import { escapeHtml, stripTags } from '../../../shared/utils/stringUtils';
import {
  buildOrcidDetailsBlockHtml,
  buildOrcidIconLinkHtml,
  normalizeAuthorName,
  normalizeOrcidUrl,
} from '../../../shared/utils/orcidUtils';

/**
 * Injects or updates author ORCID icon links and details blocks inside a scraped journal HTML page.
 * Handles OJS Health Sciences theme (.authors-string + .article-details-authors) and
 * OJS Default theme (.item.authors ul.authors), with a string fallback for non-DOM environments.
 */
export function injectOrcidLinksIntoHtml(html: string, authors?: AuthorMetadata[]): string {
  if (!html || !authors || authors.length === 0) return html;

  const hasAnyAuthorEntry = authors.some((a) => Boolean(a.name?.trim()));
  if (!hasAnyAuthorEntry) return html;

  if (typeof DOMParser !== 'undefined') {
    return injectViaDomParser(html, authors);
  }

  return injectViaStringFallback(html, authors);
}

/**
 * Renders the article body author list (.galley-article-authors), appending an inline
 * ORCID icon link next to any author that has a valid ORCID URL.
 */
export function renderBodyAuthorsHtml(
  paperAuthors: string[],
  authorMetadata?: AuthorMetadata[]
): string {
  return paperAuthors
    .map((rawAuthor, index) => {
      const plainName = stripTags(rawAuthor).trim();
      const matched = findAuthorMetadata(plainName, index, authorMetadata);
      const orcidUrl = normalizeOrcidUrl(matched?.orcid);
      const safeName = escapeHtml(rawAuthor);
      if (!orcidUrl) return safeName;
      return `${safeName}${buildOrcidIconLinkHtml(orcidUrl, plainName)}`;
    })
    .join(', ');
}

function injectViaDomParser(html: string, authors: AuthorMetadata[]): string {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    let mutated = false;

    // 1. OJS Health Sciences theme: ul.authors-string > li
    const authorStringItems = Array.from(doc.querySelectorAll('ul.authors-string > li'));
    const detailBlocks = Array.from(
      doc.querySelectorAll('.article-details-authors .article-details-author')
    );

    authorStringItems.forEach((li, index) => {
      const anchor = li.querySelector('a.author-string-href');
      const nameSpan = anchor?.querySelector('span');
      const authorName = (nameSpan?.textContent || extractTextWithoutSup(anchor || li)).trim();
      const href = anchor?.getAttribute('href')?.trim() || '';
      const targetId = href.startsWith('#') && href.length > 1 ? href.slice(1) : `author-${index + 1}`;

      const matched = findAuthorByIdOrName(targetId, authorName, index, authors);
      if (!matched) return;

      const orcidUrl = normalizeOrcidUrl(matched.orcid);
      const existingIconLink = li.querySelector('a.orcidImage, a[href*="orcid.org"]');

      if (orcidUrl) {
        if (existingIconLink) {
          existingIconLink.setAttribute('href', orcidUrl);
          existingIconLink.setAttribute('target', '_blank');
          existingIconLink.setAttribute('rel', 'noopener noreferrer');
        } else {
          const temp = doc.createElement('div');
          temp.innerHTML = buildOrcidIconLinkHtml(orcidUrl, authorName);
          const linkNode = temp.firstElementChild;
          if (linkNode) {
            if (anchor && anchor.nextSibling) {
              li.insertBefore(linkNode, anchor.nextSibling);
            } else {
              li.appendChild(linkNode);
            }
          }
        }
        mutated = true;
      } else if (existingIconLink && matched.orcidSource === 'manual') {
        existingIconLink.remove();
        mutated = true;
      }

      // Sync corresponding .article-details-author block
      const detailEl = doc.getElementById(targetId) || detailBlocks[index] || null;
      if (detailEl) {
        mutated = syncAuthorDetailsOrcidBlock(doc, detailEl, orcidUrl, matched.orcidSource) || mutated;
      }
    });

    // 2. OJS Default theme: .item.authors ul.authors > li
    if (authorStringItems.length === 0) {
      const ojsDefaultItems = Array.from(doc.querySelectorAll('.item.authors ul.authors > li'));
      ojsDefaultItems.forEach((li, index) => {
        const authorName = li.querySelector('.name')?.textContent?.trim() || '';
        const matched = findAuthorByIdOrName(`author-${index + 1}`, authorName, index, authors);
        if (!matched) return;

        const orcidUrl = normalizeOrcidUrl(matched.orcid);
        const existingSpan = li.querySelector('.orcid');
        if (orcidUrl) {
          const orcidSpan = existingSpan || doc.createElement('span');
          orcidSpan.className = 'orcid';
          orcidSpan.innerHTML = buildOrcidDetailsBlockHtml(orcidUrl).replace(
            /^<div class="article-details-author-orcid">|<\/div>$/g,
            ''
          );
          if (!existingSpan) {
            li.appendChild(orcidSpan);
          }
          mutated = true;
        } else if (existingSpan && matched.orcidSource === 'manual') {
          existingSpan.remove();
          mutated = true;
        }
      });
    }

    return mutated ? '<!DOCTYPE html>\n' + doc.documentElement.outerHTML : html;
  } catch {
    return injectViaStringFallback(html, authors);
  }
}

function syncAuthorDetailsOrcidBlock(
  doc: Document,
  detailEl: Element,
  orcidUrl: string | null,
  orcidSource?: AuthorMetadata['orcidSource']
): boolean {
  const existingBlock = detailEl.querySelector('.article-details-author-orcid');

  if (orcidUrl) {
    const temp = doc.createElement('div');
    temp.innerHTML = buildOrcidDetailsBlockHtml(orcidUrl);
    const newBlock = temp.firstElementChild;
    if (!newBlock) return false;

    if (existingBlock) {
      existingBlock.replaceWith(newBlock);
    } else {
      const bioButton = detailEl.querySelector('.article-details-bio-toggle');
      if (bioButton) {
        detailEl.insertBefore(newBlock, bioButton);
      } else {
        detailEl.appendChild(newBlock);
      }
    }
    return true;
  }

  if (existingBlock && orcidSource === 'manual') {
    existingBlock.remove();
    return true;
  }

  return false;
}

/**
 * Fallback injection when DOMParser is unavailable (e.g., Node SSR test runner).
 */
function injectViaStringFallback(html: string, authors: AuthorMetadata[]): string {
  let result = html;

  result = result.replace(
    /(<ul\b[^>]*class="[^"]*\bauthors-string\b[^"]*"[^>]*>)([\s\S]*?)(<\/ul>)/i,
    (_fullMatch, openTag: string, inner: string, closeTag: string) => {
      let idx = 0;
      const updatedInner = inner.replace(/<li\b[^>]*>[\s\S]*?<\/li>/gi, (liHtml: string) => {
        const currentIdx = idx++;
        const hrefMatch = liHtml.match(/href="#([^"]+)"/i);
        const spanMatch = liHtml.match(/<span[^>]*>([\s\S]*?)<\/span>/i);
        const targetId = hrefMatch ? hrefMatch[1] : `author-${currentIdx + 1}`;
        const authorName = spanMatch ? stripTags(spanMatch[1]).trim() : '';

        const matched = findAuthorByIdOrName(targetId, authorName, currentIdx, authors);
        const orcidUrl = normalizeOrcidUrl(matched?.orcid);
        if (!orcidUrl) return liHtml;

        const iconLinkHtml = buildOrcidIconLinkHtml(orcidUrl, authorName);
        if (/class="[^"]*\borcidImage\b[^"]*"/i.test(liHtml)) {
          return liHtml.replace(
            /<a\b[^>]*class="[^"]*\borcidImage\b[^"]*"[^>]*>[\s\S]*?<\/a>/i,
            iconLinkHtml
          );
        }
        return liHtml.replace(/<\/li>$/i, `${iconLinkHtml}</li>`);
      });
      return `${openTag}${updatedInner}${closeTag}`;
    }
  );

  // Inject into .article-details-author blocks by id
  authors.forEach((author) => {
    const orcidUrl = normalizeOrcidUrl(author.orcid);
    if (!orcidUrl || !author.id) return;

    const escapedId = author.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const blockRegex = new RegExp(
      `(<div\\b[^>]*id=["']${escapedId}["'][^>]*>[\\s\\S]*?)(<button\\b[^>]*class="[^"]*article-details-bio-toggle|<\\/div>\\s*(?=<div\\b[^>]*class="[^"]*article-details-author|<\\/div>))`,
      'i'
    );
    const hasExistingOrcidBlock = new RegExp(
      `<div\\b[^>]*id=["']${escapedId}["'][^>]*>[\\s\\S]*?article-details-author-orcid`,
      'i'
    ).test(result);

    if (blockRegex.test(result) && !hasExistingOrcidBlock) {
      result = result.replace(blockRegex, `$1${buildOrcidDetailsBlockHtml(orcidUrl)}$2`);
    }
  });

  return result;
}

function findAuthorByIdOrName(
  id: string,
  name: string,
  index: number,
  authors: AuthorMetadata[]
): AuthorMetadata | undefined {
  const byId = authors.find((a) => a.id === id);
  if (byId) return byId;
  return findAuthorMetadata(name, index, authors);
}

function findAuthorMetadata(
  name: string,
  index: number,
  authors?: AuthorMetadata[]
): AuthorMetadata | undefined {
  if (!authors || authors.length === 0) return undefined;
  const normName = normalizeAuthorName(name);
  if (normName) {
    const exact = authors.find((a) => normalizeAuthorName(a.name) === normName);
    if (exact) return exact;
  }
  return authors[index];
}

function extractTextWithoutSup(element: Element): string {
  const clone = element.cloneNode(true) as Element;
  clone.querySelectorAll('sup, svg').forEach((node) => node.remove());
  return clone.textContent || '';
}
