/**
 * Sanitizes assembled HTML prior to exporting, ensuring that all editor-specific
 * attributes (such as contenteditable, spellcheck, and editing CSS) are completely removed
 * so that the exported file is clean, static, and non-editable.
 */
export function sanitizeHtmlForExport(htmlContent: string): string {
  if (!htmlContent) return htmlContent;

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlContent, 'text/html');

    // 1. Remove all contenteditable attributes
    const editableEls = doc.querySelectorAll('[contenteditable]');
    editableEls.forEach((el) => {
      el.removeAttribute('contenteditable');
    });

    // 2. Remove injected editor helper styles
    const editStyleEl = doc.getElementById('galley-edit-styles');
    if (editStyleEl) {
      editStyleEl.remove();
    }

    // 3. Remove spellcheck attribute if attached during editing
    const spellcheckEls = doc.querySelectorAll('[spellcheck]');
    spellcheckEls.forEach((el) => {
      el.removeAttribute('spellcheck');
    });

    // 4. Reset transient Bootstrap dropdown / modal states clicked open during preview
    doc.querySelectorAll('.dropdown.show').forEach((el) => el.classList.remove('show'));
    doc.querySelectorAll('.dropdown-menu.show').forEach((menu) => {
      menu.classList.remove('show');
      menu.removeAttribute('x-placement');
      menu.removeAttribute('style');
    });
    doc.querySelectorAll('[data-toggle="dropdown"][aria-expanded="true"]').forEach((btn) => {
      btn.setAttribute('aria-expanded', 'false');
    });
    doc.querySelectorAll('.modal.show').forEach((modal) => {
      modal.classList.remove('show');
      modal.removeAttribute('style');
      modal.removeAttribute('aria-modal');
      modal.setAttribute('aria-hidden', 'true');
    });
    doc.body?.classList.remove('modal-open');
    if (doc.body?.style.paddingRight) {
      doc.body.style.removeProperty('padding-right');
      if (!doc.body.getAttribute('style')?.trim()) {
        doc.body.removeAttribute('style');
      }
    }
    doc.querySelectorAll('.modal-backdrop').forEach((el) => el.remove());

    // 5. Reset expanded OJS author details toggled open during preview
    doc.querySelectorAll('.article-details-authors .article-details-author').forEach((el) => {
      el.classList.add('hideAuthor');
    });
    doc.querySelectorAll('a.author-string-href.active').forEach((anchor) => {
      anchor.classList.remove('active');
      anchor.querySelector('.author-plus')?.classList.remove('hide');
      anchor.querySelector('.author-minus')?.classList.add('hide');
    });

    return '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
  } catch (err) {
    // Fallback string manipulation if DOMParser is unavailable
    return htmlContent
      .replace(/\s*contenteditable=["']?(true|false)?["']?/gi, '')
      .replace(/<style id="galley-edit-styles">[\s\S]*?<\/style>/gi, '');
  }
}
