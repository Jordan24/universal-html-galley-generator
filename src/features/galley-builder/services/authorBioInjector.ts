import { AuthorMetadata } from '../../../shared/types/galleyTypes';
import { normalizeAuthorName } from '../../../shared/utils/orcidUtils';
import { stripTags } from '../../../shared/utils/stringUtils';
import {
  buildAuthorBioButtonHtml,
  buildAuthorBioModalHtml,
} from '../../../shared/utils/authorBioUtils';

/**
 * Injects or updates OJS Health Sciences author Bio toggle buttons and Bootstrap
 * biography modals (#authorBiographyModal1, etc.) to match live OJS article galleys.
 */
export function injectAuthorBiosIntoHtml(html: string, authors?: AuthorMetadata[]): string {
  if (!html || !authors || authors.length === 0) return html;

  const hasBioWork = authors.some(
    (a) => Boolean(a.bioHtml?.trim()) || a.bioSource === 'manual'
  );
  if (!hasBioWork) return html;

  if (typeof DOMParser !== 'undefined') {
    return injectBioViaDomParser(html, authors);
  }

  return injectBioViaStringFallback(html, authors);
}

function injectBioViaDomParser(html: string, authors: AuthorMetadata[]): string {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    let mutated = false;

    const authorStringItems = Array.from(doc.querySelectorAll('ul.authors-string > li'));
    const detailBlocks = Array.from(
      doc.querySelectorAll('.article-details-authors .article-details-author')
    );

    if (authorStringItems.length === 0 && detailBlocks.length === 0) {
      return html;
    }

    const totalSlots = Math.max(authorStringItems.length, detailBlocks.length);

    for (let index = 0; index < totalSlots; index++) {
      const li = authorStringItems[index];
      const anchor = li?.querySelector('a.author-string-href');
      const nameSpan = anchor?.querySelector('span');
      const href = anchor?.getAttribute('href')?.trim() || '';
      const targetId = href.startsWith('#') && href.length > 1 ? href.slice(1) : `author-${index + 1}`;
      const detailEl = doc.getElementById(targetId) || detailBlocks[index] || null;
      if (!detailEl) continue;

      const domName = (
        nameSpan?.textContent ||
        detailEl.querySelector('.article-details-author-name')?.textContent ||
        extractTextWithoutSup(anchor || li || detailEl)
      ).trim();

      const matched = findAuthorByIdOrName(targetId, domName, index, authors);
      if (!matched) continue;

      const existingButton = detailEl.querySelector('.article-details-bio-toggle');
      const { modalId, titleId } = resolveModalIds(existingButton, matched.id, index);
      const cleanBioHtml = matched.bioHtml?.trim() || '';

      if (cleanBioHtml) {
        if (existingButton) {
          existingButton.setAttribute('data-toggle', 'modal');
          existingButton.setAttribute('data-target', `#${modalId}`);
        } else {
          const tempBtn = doc.createElement('div');
          tempBtn.innerHTML = buildAuthorBioButtonHtml(modalId);
          const btnNode = tempBtn.firstElementChild;
          if (btnNode) detailEl.appendChild(btnNode);
        }

        upsertBioModalInDocument(doc, modalId, titleId, domName || matched.name, cleanBioHtml);
        mutated = true;
      } else if (matched.bioSource === 'manual') {
        if (existingButton) {
          existingButton.remove();
          mutated = true;
        }
        const existingModal = doc.getElementById(modalId);
        if (existingModal) {
          existingModal.remove();
          mutated = true;
        }
      }
    }

    return mutated ? '<!DOCTYPE html>\n' + doc.documentElement.outerHTML : html;
  } catch {
    return injectBioViaStringFallback(html, authors);
  }
}

function upsertBioModalInDocument(
  doc: Document,
  modalId: string,
  titleId: string,
  authorName: string,
  bioHtml: string
): void {
  const tempModal = doc.createElement('div');
  tempModal.innerHTML = buildAuthorBioModalHtml(modalId, titleId, authorName, bioHtml);
  const newModal = tempModal.firstElementChild;
  if (!newModal || !doc.body) return;

  const existingModal = doc.getElementById(modalId);
  if (existingModal) {
    existingModal.replaceWith(newModal);
    return;
  }

  const loginModal = doc.getElementById('loginModal');
  if (loginModal && loginModal.parentNode) {
    loginModal.parentNode.insertBefore(newModal, loginModal);
    return;
  }

  const firstBodyScript = Array.from(doc.body.children).find(
    (child) => child.tagName.toLowerCase() === 'script'
  );
  if (firstBodyScript) {
    doc.body.insertBefore(newModal, firstBodyScript);
    return;
  }

  doc.body.appendChild(newModal);
}

/**
 * Fallback injection when DOMParser is unavailable (e.g., Node SSR test runner).
 */
function injectBioViaStringFallback(html: string, authors: AuthorMetadata[]): string {
  let result = html;
  const modalsToInsert: string[] = [];

  authors.forEach((author, index) => {
    const cleanBioHtml = author.bioHtml?.trim() || '';
    const detailId = author.id || `author-${index + 1}`;
    const { modalId, titleId } = resolveModalIds(null, detailId, index);
    const escapedModalId = escapeRegExp(modalId);

    const detailBounds = findElementBoundsById(result, detailId);

    if (!cleanBioHtml) {
      if (author.bioSource === 'manual') {
        const btnRemoveRegex = new RegExp(
          `<button\\b[^>]*class="[^"]*article-details-bio-toggle[^"]*"[^>]*data-target=["']#${escapedModalId}["'][^>]*>[\\s\\S]*?<\\/button>`,
          'gi'
        );
        result = result.replace(btnRemoveRegex, '');
        const modalBounds = findElementBoundsById(result, modalId);
        if (modalBounds) {
          result = result.slice(0, modalBounds.start) + result.slice(modalBounds.end);
        }
      }
      return;
    }

    if (!detailBounds) return;

    const detailHtml = result.slice(detailBounds.start, detailBounds.end);
    const hasExistingButton = /article-details-bio-toggle/i.test(detailHtml);

    if (!hasExistingButton) {
      const insertAt = detailBounds.closeTagStart;
      result =
        result.slice(0, insertAt) +
        buildAuthorBioButtonHtml(modalId) +
        result.slice(insertAt);
    }

    const modalHtml = buildAuthorBioModalHtml(modalId, titleId, author.name, cleanBioHtml);
    const existingModalBounds = findElementBoundsById(result, modalId);

    if (existingModalBounds) {
      result =
        result.slice(0, existingModalBounds.start) +
        modalHtml +
        result.slice(existingModalBounds.end);
    } else {
      modalsToInsert.push(modalHtml);
    }
  });

  if (modalsToInsert.length > 0) {
    const joinedModals = `\n${modalsToInsert.join('\n')}\n`;
    if (/<div\b[^>]*id=["']loginModal["']/i.test(result)) {
      result = result.replace(/(<div\b[^>]*id=["']loginModal["'])/i, `${joinedModals}$1`);
    } else if (/<\/body>/i.test(result)) {
      result = result.replace(/<\/body>/i, `${joinedModals}</body>`);
    } else {
      result += joinedModals;
    }
  }

  return result;
}

function resolveModalIds(
  existingButton: Element | null,
  authorId: string,
  index: number
): { modalId: string; titleId: string } {
  const existingTarget =
    existingButton?.getAttribute('data-target')?.trim() ||
    existingButton?.getAttribute('data-bs-target')?.trim() ||
    '';

  if (existingTarget.startsWith('#') && existingTarget.length > 1) {
    const modalId = existingTarget.slice(1);
    const numMatch = modalId.match(/(\d+)$/);
    const titleId = numMatch ? `authorBiographyModalTitle${numMatch[1]}` : `${modalId}Title`;
    return { modalId, titleId };
  }

  const idNumMatch = authorId.match(/(\d+)$/);
  const suffix = idNumMatch ? idNumMatch[1] : String(index + 1);
  return {
    modalId: `authorBiographyModal${suffix}`,
    titleId: `authorBiographyModalTitle${suffix}`,
  };
}

function findAuthorByIdOrName(
  id: string,
  name: string,
  index: number,
  authors: AuthorMetadata[]
): AuthorMetadata | undefined {
  const byId = authors.find((a) => a.id === id);
  if (byId) return byId;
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
  return stripTags(clone.textContent || '');
}

function findElementBoundsById(
  html: string,
  elementId: string
): { start: number; closeTagStart: number; end: number } | null {
  const openRegex = new RegExp(`<div\\b[^>]*\\bid=["']${escapeRegExp(elementId)}["'][^>]*>`, 'i');
  const openMatch = openRegex.exec(html);
  if (!openMatch || openMatch.index === undefined) return null;

  const start = openMatch.index;
  const tagRegex = /<\/?div\b[^>]*>/gi;
  tagRegex.lastIndex = start + openMatch[0].length;
  let depth = 1;
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(html)) !== null) {
    if (match[0].startsWith('</')) {
      depth -= 1;
      if (depth === 0) {
        return { start, closeTagStart: match.index, end: match.index + match[0].length };
      }
    } else if (!match[0].endsWith('/>')) {
      depth += 1;
    }
  }

  return null;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
