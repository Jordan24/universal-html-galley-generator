import { escapeHtml } from './stringUtils';
import { formatPlainTextBioToHtml, sanitizeBioHtml } from './authorBioUtils';

interface SanitizerConfigLike {
  elements?: string[];
  attributes?: string[];
}

interface ElementWithSetHtml extends HTMLElement {
  setHTML?: (input: string, options?: { sanitizer?: SanitizerConfigLike }) => void;
}

const BIO_EDITOR_SANITIZER_CONFIG: SanitizerConfigLike = {
  elements: ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 'sup', 'sub', 'a', 'ul', 'ol', 'li'],
  attributes: ['href', 'target', 'rel'],
};

const DROP_WITH_CONTENT_TAGS = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'noscript',
  'template', 'svg', 'math', 'head', 'title', 'meta', 'link',
]);

const BLOCK_CONTAINER_TAGS = new Set([
  'p', 'div', 'section', 'article', 'blockquote',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'footer', 'aside', 'pre',
]);

const LIST_TAGS = new Set(['ul', 'ol']);
const ALLOWED_HYDRATE_TAGS = new Set(BIO_EDITOR_SANITIZER_CONFIG.elements ?? []);
const HTML_TAG_PATTERN = /<[a-z!/][^>]*>/i;

/**
 * Normalizes and sanitizes rich bio HTML (or plain text) into clean semantic HTML
 * supporting bold (<strong>), italic (<em>), underline (<u>), links, lists, and paragraphs.
 */
export function normalizeBioRichHtml(input: string): string {
  if (!input) return '';
  if (!HTML_TAG_PATTERN.test(input)) return formatPlainTextBioToHtml(input);
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(input, 'text/html');
    return serializeBioContainer(doc.body);
  }
  return normalizeBioRichHtmlFallback(input);
}

/**
 * Serializes a live contentEditable bio element into clean, sanitized semantic HTML.
 */
export function serializeBioContainer(container: HTMLElement): string {
  const blocks: string[] = [];
  let inlineBuffer = '';

  const flushInlineBuffer = () => {
    const cleaned = trimInlineBlockEdges(inlineBuffer);
    if (hasVisibleInlineContent(cleaned)) blocks.push(`<p>${cleaned}</p>`);
    inlineBuffer = '';
  };

  const walkBlockChildren = (parent: Node) => {
    Array.from(parent.childNodes).forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        inlineBuffer += escapeHtml(normalizeNbsp(child.textContent ?? ''));
        return;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) return;

      const el = child as HTMLElement;
      const tag = el.tagName.toLowerCase();
      if (DROP_WITH_CONTENT_TAGS.has(tag)) return;

      if (LIST_TAGS.has(tag)) {
        flushInlineBuffer();
        const items = Array.from(el.children)
          .filter((li) => li.tagName.toLowerCase() === 'li')
          .map((li) => trimInlineBlockEdges(serializeInlineChildren(li)))
          .filter(hasVisibleInlineContent)
          .map((content) => `<li>${content}</li>`);
        if (items.length > 0) blocks.push(`<${tag}>${items.join('')}</${tag}>`);
        return;
      }

      if (BLOCK_CONTAINER_TAGS.has(tag) || tag === 'li') {
        flushInlineBuffer();
        const hasNestedBlocks = Array.from(el.children).some((grand) => {
          const gTag = grand.tagName.toLowerCase();
          return BLOCK_CONTAINER_TAGS.has(gTag) || LIST_TAGS.has(gTag);
        });
        if (hasNestedBlocks) {
          walkBlockChildren(el);
          flushInlineBuffer();
        } else {
          const cleaned = trimInlineBlockEdges(applyStyleWrappers(el, serializeInlineChildren(el)));
          if (hasVisibleInlineContent(cleaned)) blocks.push(`<p>${cleaned}</p>`);
        }
        return;
      }

      inlineBuffer += serializeInlineNode(el);
    });
  };

  walkBlockChildren(container);
  flushInlineBuffer();
  return blocks.join('\n');
}

/**
 * Safely populates a contentEditable bio element using the native Sanitizer API
 * (`Element.setHTML`) when available, falling back to strict allowlist DOM cloning.
 */
export function hydrateSafeBioEditor(container: HTMLElement, bioHtml: string | undefined): void {
  const cleanHtml = normalizeBioRichHtml(bioHtml ?? '');
  if (!cleanHtml) {
    container.replaceChildren();
    return;
  }

  const modernEl = container as ElementWithSetHtml;
  if (typeof modernEl.setHTML === 'function') {
    modernEl.setHTML(cleanHtml, { sanitizer: BIO_EDITOR_SANITIZER_CONFIG });
    return;
  }
  container.replaceChildren(buildAllowedBioFragment(cleanHtml, container.ownerDocument));
}

/**
 * Parses clean bio HTML into a DocumentFragment containing only allowlisted nodes.
 */
export function buildAllowedBioFragment(cleanHtml: string, targetDoc: Document): DocumentFragment {
  const parsed = new DOMParser().parseFromString(cleanHtml, 'text/html');
  const fragment = targetDoc.createDocumentFragment();
  Array.from(parsed.body.childNodes).forEach((node) => {
    const cloned = cloneAllowedNode(node, targetDoc);
    if (cloned) fragment.appendChild(cloned);
  });
  return fragment;
}

export function hasBoldInlineStyle(el: HTMLElement): boolean {
  const weight = (el.style?.fontWeight || '').trim().toLowerCase();
  if (!weight) return false;
  if (weight === 'bold' || weight === 'bolder') return true;
  const numeric = Number(weight);
  return !Number.isNaN(numeric) && numeric >= 600;
}

export function hasItalicInlineStyle(el: HTMLElement): boolean {
  const fontStyle = (el.style?.fontStyle || '').trim().toLowerCase();
  return fontStyle === 'italic' || fontStyle === 'oblique';
}

export function hasUnderlineInlineStyle(el: HTMLElement): boolean {
  const textDeco = (el.style?.textDecorationLine || el.style?.textDecoration || '').trim().toLowerCase();
  return /\bunderline\b/.test(textDeco);
}

function serializeInlineChildren(parent: Node): string {
  return Array.from(parent.childNodes)
    .map((child) => serializeInlineNode(child))
    .join('');
}

function serializeInlineNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return escapeHtml(normalizeNbsp(node.textContent ?? ''));
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return '';

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (DROP_WITH_CONTENT_TAGS.has(tag)) return '';
  if (tag === 'br') return '<br>';

  let inner = serializeInlineChildren(el);
  if (!inner) return '';

  if (tag === 'b' || tag === 'strong') {
    return applyStyleWrappers(el, `<strong>${inner}</strong>`, { skipBold: true });
  }
  if (tag === 'i' || tag === 'em') {
    return applyStyleWrappers(el, `<em>${inner}</em>`, { skipItalic: true });
  }
  if (tag === 'u') {
    return applyStyleWrappers(el, `<u>${inner}</u>`, { skipUnderline: true });
  }
  if (tag === 'sup' || tag === 'sub') {
    return applyStyleWrappers(el, `<${tag}>${inner}</${tag}>`);
  }
  if (tag === 'a') {
    const safeHref = sanitizeBioHref(el.getAttribute('href'));
    const styledInner = applyStyleWrappers(el, inner);
    if (!safeHref) return styledInner;
    return `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer">${styledInner}</a>`;
  }

  return applyStyleWrappers(el, inner);
}

function applyStyleWrappers(
  el: HTMLElement,
  content: string,
  opts?: { skipBold?: boolean; skipItalic?: boolean; skipUnderline?: boolean }
): string {
  if (!content) return '';
  let result = content;
  if (!opts?.skipUnderline && hasUnderlineInlineStyle(el)) result = `<u>${result}</u>`;
  if (!opts?.skipItalic && hasItalicInlineStyle(el)) result = `<em>${result}</em>`;
  if (!opts?.skipBold && hasBoldInlineStyle(el)) result = `<strong>${result}</strong>`;
  return result;
}

function sanitizeBioHref(rawHref: string | null): string | null {
  if (!rawHref) return null;
  const trimmed = rawHref.trim();
  return /^(?:https?:|mailto:)/i.test(trimmed) ? trimmed : null;
}

function cloneAllowedNode(node: Node, targetDoc: Document): Node | null {
  if (node.nodeType === Node.TEXT_NODE) {
    return targetDoc.createTextNode(node.textContent ?? '');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return null;

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (!ALLOWED_HYDRATE_TAGS.has(tag)) return null;

  const clone = targetDoc.createElement(tag);
  if (tag === 'a') {
    const safeHref = sanitizeBioHref(el.getAttribute('href'));
    if (safeHref) {
      clone.setAttribute('href', safeHref);
      clone.setAttribute('target', '_blank');
      clone.setAttribute('rel', 'noopener noreferrer');
    }
  }

  Array.from(el.childNodes).forEach((child) => {
    const childClone = cloneAllowedNode(child, targetDoc);
    if (childClone) clone.appendChild(childClone);
  });
  return clone;
}

function trimInlineBlockEdges(html: string): string {
  return html
    .replace(/^(?:<br\s*\/?>|\s)+/i, '')
    .replace(/(?:<br\s*\/?>|\s)+$/i, '');
}

function hasVisibleInlineContent(html: string): boolean {
  const textOnly = html.replace(/<[^>]+>/g, '').replace(/&nbsp;/gi, ' ').trim();
  return textOnly.length > 0;
}

function normalizeNbsp(text: string): string {
  return text.replace(/\u00A0/g, ' ');
}

function normalizeBioRichHtmlFallback(html: string): string {
  const stripped = sanitizeBioHtml(html)
    .replace(/<(?:b|strong)\b[^>]*>/gi, '<strong>')
    .replace(/<\/(?:b|strong)>/gi, '</strong>')
    .replace(/<(?:i|em)\b[^>]*>/gi, '<em>')
    .replace(/<\/(?:i|em)>/gi, '</em>')
    .replace(/<u\b[^>]*>/gi, '<u>')
    .replace(/<\/u>/gi, '</u>')
    .replace(/<div\b[^>]*>/gi, '<p>')
    .replace(/<\/div>/gi, '</p>')
    .replace(/<p\b[^>]*>/gi, '<p>')
    .replace(/<span\b[^>]*>|<\/span>/gi, '')
    .trim();

  if (!hasVisibleInlineContent(stripped)) return '';
  return /^\s*<(?:p|ul|ol)\b/i.test(stripped) ? stripped : `<p>${stripped}</p>`;
}
