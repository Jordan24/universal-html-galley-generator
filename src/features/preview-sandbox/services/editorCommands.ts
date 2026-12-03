export interface ToolbarState {
  isBold: boolean;
  isItalic: boolean;
  isUnderline: boolean;
  isSuperscript: boolean;
  isSubscript: boolean;
  isJustifyLeft: boolean;
  isJustifyCenter: boolean;
  isJustifyRight: boolean;
  isJustifyFull: boolean;
  blockTag: string;
  fontSize: string;
}

export const DEFAULT_TOOLBAR_STATE: ToolbarState = {
  isBold: false,
  isItalic: false,
  isUnderline: false,
  isSuperscript: false,
  isSubscript: false,
  isJustifyLeft: false,
  isJustifyCenter: false,
  isJustifyRight: false,
  isJustifyFull: false,
  blockTag: 'p',
  fontSize: '3',
};

export function setupIframeEditing(doc: Document): void {
  const targetEl = getEditableRoot(doc);
  if (!targetEl) return;

  targetEl.contentEditable = 'true';

  if (!doc.getElementById('galley-edit-styles')) {
    const styleEl = doc.createElement('style');
    styleEl.id = 'galley-edit-styles';
    styleEl.textContent = `
      [contenteditable="true"]:focus { outline: 2px dashed rgba(59, 130, 246, 0.5); outline-offset: 4px; border-radius: 4px; }
      .galley-section:hover, .galley-heading:hover, .galley-paragraph:hover { background: rgba(59, 130, 246, 0.02); }
    `;
    doc.head.appendChild(styleEl);
  }
}

export function scheduleScrollRestore(
  win: Window | null,
  getScrollPos: () => { top: number; left: number }
): void {
  if (!win) return;
  const restore = () => {
    const { top, left } = getScrollPos();
    if (top > 0 || left > 0) {
      win.scrollTo({ top, left, behavior: 'instant' });
    }
  };
  restore();
  requestAnimationFrame(() => {
    restore();
    requestAnimationFrame(restore);
  });
  setTimeout(restore, 50);
  setTimeout(restore, 150);
}

const INLINE_TAG_FALLBACKS: Record<string, string> = {
  bold: 'b',
  italic: 'i',
  underline: 'u',
  superscript: 'sup',
  subscript: 'sub',
};

export function getEditableRoot(doc: Document): HTMLElement | null {
  return (
    doc.querySelector<HTMLElement>('.galley-article-body') ||
    doc.querySelector<HTMLElement>('.galley-container') ||
    doc.body
  );
}

export function isRangeInsideEditable(doc: Document, range: Range): boolean {
  const editableRoot = getEditableRoot(doc);
  if (!editableRoot) return false;
  return (
    editableRoot.contains(range.startContainer) &&
    editableRoot.contains(range.endContainer)
  );
}

export function captureSelectionRange(doc: Document): Range | null {
  try {
    const sel = doc.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const range = sel.getRangeAt(0);
    if (!isRangeInsideEditable(doc, range)) return null;
    return range.cloneRange();
  } catch {
    return null;
  }
}

export function resolveRestorableRange(
  doc: Document,
  savedRange: Range | null
): Range | null {
  if (doc.hasFocus()) {
    const liveRange = captureSelectionRange(doc);
    if (liveRange && (!liveRange.collapsed || !savedRange || savedRange.collapsed)) {
      return liveRange;
    }
  }

  if (
    savedRange &&
    savedRange.startContainer.isConnected &&
    savedRange.endContainer.isConnected &&
    isRangeInsideEditable(doc, savedRange)
  ) {
    return savedRange.cloneRange();
  }

  return captureSelectionRange(doc);
}

export function restoreIframeFocusAndSelection(
  doc: Document,
  range: Range | null
): void {
  const win = doc.defaultView;
  const scrollX = win?.scrollX ?? doc.documentElement.scrollLeft ?? 0;
  const scrollY = win?.scrollY ?? doc.documentElement.scrollTop ?? 0;

  try {
    win?.focus();
    const editableRoot = getEditableRoot(doc);
    if (editableRoot && doc.activeElement !== editableRoot) {
      editableRoot.focus({ preventScroll: true });
    }
  } catch {
    // Ignore focus errors in restricted frames
  }

  if (range) {
    try {
      const sel = doc.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(range);
      }
    } catch {
      // Ignore range restoration errors if nodes detached
    }
  }

  if (win && (win.scrollX !== scrollX || win.scrollY !== scrollY)) {
    win.scrollTo({ left: scrollX, top: scrollY, behavior: 'instant' });
  }
}

function applyInlineTagFallback(doc: Document, tagName: string): boolean {
  const sel = doc.getSelection();
  if (!sel || sel.rangeCount === 0) return false;
  const range = sel.getRangeAt(0);
  if (range.collapsed || !isRangeInsideEditable(doc, range)) return false;

  try {
    const wrapper = doc.createElement(tagName);
    const fragment = range.extractContents();
    wrapper.appendChild(fragment);
    range.insertNode(wrapper);

    const nextRange = doc.createRange();
    nextRange.selectNodeContents(wrapper);
    sel.removeAllRanges();
    sel.addRange(nextRange);
    return true;
  } catch {
    return false;
  }
}

export function executeCommand(
  doc: Document,
  command: string,
  value: string | undefined = undefined
): boolean {
  try {
    const succeeded = doc.execCommand(command, false, value);
    if (!succeeded && INLINE_TAG_FALLBACKS[command]) {
      return applyInlineTagFallback(doc, INLINE_TAG_FALLBACKS[command]);
    }
    return succeeded;
  } catch (err) {
    console.warn(`Failed to execute command "${command}":`, err);
    if (INLINE_TAG_FALLBACKS[command]) {
      return applyInlineTagFallback(doc, INLINE_TAG_FALLBACKS[command]);
    }
    return false;
  }
}

export function formatBlock(doc: Document, tag: string): void {
  const normalizedTag = tag.startsWith('<') ? tag : `<${tag}>`;
  executeCommand(doc, 'formatBlock', normalizedTag);
}

export function setFontSize(doc: Document, size: string): void {
  // execCommand 'fontSize' uses values 1-7
  executeCommand(doc, 'fontSize', size);
}

export function promptAndCreateLink(doc: Document, savedRange?: Range | null): void {
  const rangeSnapshot = savedRange ? savedRange.cloneRange() : captureSelectionRange(doc);
  const selection = doc.getSelection();
  const defaultUrl = (rangeSnapshot?.toString() || selection?.toString() || '').trim();
  const initial = defaultUrl.startsWith('http') ? defaultUrl : 'https://';
  const url = window.prompt('Enter link URL:', initial);
  if (url && url.trim() !== '') {
    restoreIframeFocusAndSelection(doc, rangeSnapshot);
    executeCommand(doc, 'createLink', url.trim());
  }
}

export function removeLink(doc: Document): void {
  executeCommand(doc, 'unlink');
}

export function getToolbarState(doc: Document): ToolbarState {
  let isBold = false;
  let isItalic = false;
  let isUnderline = false;
  let isSuperscript = false;
  let isSubscript = false;
  let isJustifyLeft = false;
  let isJustifyCenter = false;
  let isJustifyRight = false;
  let isJustifyFull = false;
  let blockTag = 'p';
  let fontSize = '3';

  try {
    isBold = doc.queryCommandState('bold');
    isItalic = doc.queryCommandState('italic');
    isUnderline = doc.queryCommandState('underline');
    isSuperscript = doc.queryCommandState('superscript');
    isSubscript = doc.queryCommandState('subscript');
    isJustifyLeft = doc.queryCommandState('justifyLeft');
    isJustifyCenter = doc.queryCommandState('justifyCenter');
    isJustifyRight = doc.queryCommandState('justifyRight');
    isJustifyFull = doc.queryCommandState('justifyFull');

    const blockVal = doc.queryCommandValue('formatBlock');
    if (blockVal) {
      blockTag = blockVal.toLowerCase().replace(/[^a-z0-9]/g, '');
    }

    const sizeVal = doc.queryCommandValue('fontSize');
    if (sizeVal) {
      fontSize = String(sizeVal);
    }
  } catch (err) {
    // Ignore error if document selection is inactive
  }

  return {
    isBold,
    isItalic,
    isUnderline,
    isSuperscript,
    isSubscript,
    isJustifyLeft,
    isJustifyCenter,
    isJustifyRight,
    isJustifyFull,
    blockTag: blockTag || 'p',
    fontSize: fontSize || '3',
  };
}
