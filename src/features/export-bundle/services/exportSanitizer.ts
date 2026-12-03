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
    doc.body?.classList.remove('modal-open');
    doc.querySelectorAll('.modal-backdrop').forEach((el) => el.remove());

    return '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
  } catch (err) {
    // Fallback string manipulation if DOMParser is unavailable
    return htmlContent
      .replace(/\s*contenteditable=["']?(true|false)?["']?/gi, '')
      .replace(/<style id="galley-edit-styles">[\s\S]*?<\/style>/gi, '');
  }
}
