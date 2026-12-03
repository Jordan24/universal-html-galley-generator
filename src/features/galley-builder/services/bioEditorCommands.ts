import {
  buildAllowedBioFragment,
  hasBoldInlineStyle,
  hasItalicInlineStyle,
  hasUnderlineInlineStyle,
  normalizeBioRichHtml,
} from '../../../shared/utils/authorBioRichText';
import { escapeHtml } from '../../../shared/utils/stringUtils';

export type BioFormatCommand = 'bold' | 'italic' | 'underline';

export interface BioFormatState {
  isBold: boolean;
  isItalic: boolean;
  isUnderline: boolean;
}

export const EMPTY_BIO_FORMAT_STATE: BioFormatState = {
  isBold: false,
  isItalic: false,
  isUnderline: false,
};

const FORMAT_TAG_MAP: Record<BioFormatCommand, string> = {
  bold: 'strong',
  italic: 'em',
  underline: 'u',
};

const SINGLE_PARAGRAPH_PATTERN = /^<p>([\s\S]*)<\/p>$/i;

/**
 * Checks whether a selection range is fully contained within the bio editor element.
 */
export function isRangeInsideElement(root: HTMLElement, range: Range): boolean {
  return root.contains(range.startContainer) && root.contains(range.endContainer);
}

/**
 * Captures the current selection range if it resides inside the bio editor element.
 */
export function captureEditorSelection(editorEl: HTMLElement): Range | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (!isRangeInsideElement(editorEl, range)) return null;
  return range.cloneRange();
}

/**
 * Applies bold, italic, or underline formatting to the active selection inside the bio editor.
 */
export function applyBioInlineFormat(
  editorEl: HTMLElement,
  command: BioFormatCommand,
  savedRange: Range | null
): boolean {
  restoreEditorSelection(editorEl, savedRange);

  try {
    document.execCommand('styleWithCSS', false, 'false');
  } catch {
    // Ignore unsupported styleWithCSS
  }

  try {
    const succeeded = document.execCommand(command, false);
    if (succeeded) return true;
  } catch {
    // Fall back to explicit DOM range wrapping
  }

  return toggleInlineTagFallback(editorEl, FORMAT_TAG_MAP[command]);
}

/**
 * Inserts sanitized HTML or plain text from a paste event into the bio editor,
 * preserving bold, italic, underline, and links while stripping foreign styles.
 */
export function insertSanitizedBioPaste(
  editorEl: HTMLElement,
  clipboardData: DataTransfer
): boolean {
  const rawHtml = clipboardData.getData('text/html');
  const rawText = clipboardData.getData('text/plain');

  let cleanInsertHtml = '';
  if (rawHtml && rawHtml.trim()) {
    const normalized = normalizeBioRichHtml(rawHtml);
    const singleParaMatch = normalized.match(SINGLE_PARAGRAPH_PATTERN);
    const hasMultipleParagraphs = /<\/p>\s*<p>/i.test(normalized);
    cleanInsertHtml =
      singleParaMatch && !hasMultipleParagraphs ? singleParaMatch[1] : normalized;
  } else if (rawText) {
    const normalizedText = rawText.replace(/\r\n/g, '\n');
    cleanInsertHtml = normalizedText.includes('\n\n')
      ? normalizeBioRichHtml(normalizedText)
      : escapeHtml(normalizedText).replace(/\n/g, '<br>');
  }

  if (!cleanInsertHtml) return false;

  try {
    if (document.execCommand('insertHTML', false, cleanInsertHtml)) {
      return true;
    }
  } catch {
    // Fall back to manual range fragment insertion
  }

  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return false;
  const range = sel.getRangeAt(0);
  if (!isRangeInsideElement(editorEl, range)) return false;

  range.deleteContents();
  const fragment = buildAllowedBioFragment(cleanInsertHtml, editorEl.ownerDocument);
  const lastInserted = fragment.lastChild;
  range.insertNode(fragment);

  if (lastInserted) {
    const nextRange = editorEl.ownerDocument.createRange();
    nextRange.setStartAfter(lastInserted);
    nextRange.collapse(true);
    sel.removeAllRanges();
    sel.addRange(nextRange);
  }
  return true;
}

/**
 * Queries whether bold, italic, and underline are active for the current selection in the bio editor.
 */
export function queryBioFormatState(editorEl: HTMLElement | null): BioFormatState {
  if (!editorEl) return EMPTY_BIO_FORMAT_STATE;

  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return EMPTY_BIO_FORMAT_STATE;
  const range = sel.getRangeAt(0);
  if (!isRangeInsideElement(editorEl, range)) return EMPTY_BIO_FORMAT_STATE;

  let isBold = false;
  let isItalic = false;
  let isUnderline = false;

  try {
    isBold = document.queryCommandState('bold');
    isItalic = document.queryCommandState('italic');
    isUnderline = document.queryCommandState('underline');
  } catch {
    // Fall back to ancestor inspection below
  }

  const ancestorState = inspectAncestorFormatState(editorEl, range.commonAncestorContainer);
  return {
    isBold: isBold || ancestorState.isBold,
    isItalic: isItalic || ancestorState.isItalic,
    isUnderline: isUnderline || ancestorState.isUnderline,
  };
}

function restoreEditorSelection(editorEl: HTMLElement, savedRange: Range | null): void {
  editorEl.focus({ preventScroll: true });

  const sel = window.getSelection();
  if (!sel) return;

  const hasLiveSelectionInEditor =
    sel.rangeCount > 0 && isRangeInsideElement(editorEl, sel.getRangeAt(0));
  if (hasLiveSelectionInEditor) return;

  if (
    savedRange &&
    savedRange.startContainer.isConnected &&
    savedRange.endContainer.isConnected &&
    isRangeInsideElement(editorEl, savedRange)
  ) {
    sel.removeAllRanges();
    sel.addRange(savedRange.cloneRange());
    return;
  }

  const endRange = document.createRange();
  endRange.selectNodeContents(editorEl);
  endRange.collapse(false);
  sel.removeAllRanges();
  sel.addRange(endRange);
}

function inspectAncestorFormatState(root: HTMLElement, startNode: Node): BioFormatState {
  let isBold = false;
  let isItalic = false;
  let isUnderline = false;

  let node: Node | null =
    startNode.nodeType === Node.ELEMENT_NODE ? startNode : startNode.parentNode;

  while (node && node !== root && node.nodeType === Node.ELEMENT_NODE) {
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === 'b' || tag === 'strong' || hasBoldInlineStyle(el)) isBold = true;
    if (tag === 'i' || tag === 'em' || hasItalicInlineStyle(el)) isItalic = true;
    if (tag === 'u' || hasUnderlineInlineStyle(el)) isUnderline = true;
    node = node.parentNode;
  }

  return { isBold, isItalic, isUnderline };
}

function toggleInlineTagFallback(editorEl: HTMLElement, tagName: string): boolean {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return false;
  const range = sel.getRangeAt(0);
  if (range.collapsed || !isRangeInsideElement(editorEl, range)) return false;

  try {
    const wrapper = document.createElement(tagName);
    const fragment = range.extractContents();
    wrapper.appendChild(fragment);
    range.insertNode(wrapper);

    const nextRange = document.createRange();
    nextRange.selectNodeContents(wrapper);
    sel.removeAllRanges();
    sel.addRange(nextRange);
    return true;
  } catch {
    return false;
  }
}
