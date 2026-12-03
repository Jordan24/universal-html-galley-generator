import { FootnoteItem } from '../../../shared/types/galleyTypes';
import { DocxRelationship } from '../types/docxTypes';
import { linkifyHtml } from '../../../shared/utils/linkifier';
import { escapeHtml, cleanUpHtmlTags } from '../../../shared/utils/stringUtils';

/**
 * Parses word/footnotes.xml to extract structured FootnoteItem definitions
 * with rich formatting (italics, bold, underline, links).
 */
export function parseDocxFootnotesXml(
  footnotesXmlText: string,
  relsMap?: Map<string, DocxRelationship>
): FootnoteItem[] {
  const footnotes: FootnoteItem[] = [];
  if (!footnotesXmlText) return footnotes;

  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(footnotesXmlText, 'application/xml');
  const footnoteNodes = xmlDoc.getElementsByTagName('w:footnote');

  for (let i = 0; i < footnoteNodes.length; i++) {
    const fnNode = footnoteNodes[i];
    const idAttr = fnNode.getAttribute('w:id');
    const typeAttr = fnNode.getAttribute('w:type');

    // Skip separators and negative/zero IDs
    if (!idAttr || typeAttr === 'separator' || typeAttr === 'continuationSeparator' || typeAttr === 'continuationNotice') {
      continue;
    }

    const id = parseInt(idAttr, 10);
    if (isNaN(id) || id <= 0) continue;

    // Parse all paragraphs within this footnote
    const pNodes = fnNode.getElementsByTagName('w:p');
    const pTexts: string[] = [];

    for (let pIdx = 0; pIdx < pNodes.length; pIdx++) {
      const pNode = pNodes[pIdx];
      const pContent = parseFootnoteParagraph(pNode, relsMap);
      if (pContent.trim()) {
        pTexts.push(pContent.trim());
      }
    }

    let combinedText = pTexts.join(' ');
    // Remove leading footnote number if present (e.g. "1. Footnote text" or "1 Footnote text")
    combinedText = combinedText.replace(/^(\s*<[^>]+>)*\d+[\.\:\s]+/, '');
    const cleanedText = linkifyHtml(cleanUpHtmlTags(combinedText));

    footnotes.push({
      id,
      label: `${id}`,
      text: cleanedText,
      refAnchorId: `fnref-${id}`,
      footnoteAnchorId: `fn-${id}`,
    });
  }

  return footnotes.sort((a, b) => a.id - b.id);
}

function parseFootnoteParagraph(pNode: Element, relsMap?: Map<string, DocxRelationship>): string {
  let result = '';

  for (let child = pNode.firstElementChild; child !== null; child = child.nextElementSibling) {
    const nodeName = child.nodeName.toLowerCase();

    if (nodeName === 'w:r') {
      // Check if it's a footnoteRef run (skip the number marker itself)
      if (child.getElementsByTagName('w:footnoteRef').length > 0) {
        continue;
      }
      result += parseRun(child);
    } else if (nodeName === 'w:hyperlink') {
      result += parseHyperlink(child, relsMap);
    }
  }

  return result;
}

function parseRun(rNode: Element): string {
  const rPr = rNode.getElementsByTagName('w:rPr')[0];
  const isBold = hasPrElement(rPr, 'w:b');
  const isItalic = hasPrElement(rPr, 'w:i');
  const isUnderline = hasPrElement(rPr, 'w:u');
  const isStrike = hasPrElement(rPr, 'w:strike');

  const vertAlignEl = rPr?.getElementsByTagName('w:vertAlign')[0];
  const vertAlignVal = vertAlignEl?.getAttribute('w:val') || '';
  const isSuperscript = vertAlignVal === 'superscript';
  const isSubscript = vertAlignVal === 'subscript';

  let rawText = '';
  const tNodes = rNode.getElementsByTagName('w:t');
  for (let i = 0; i < tNodes.length; i++) {
    rawText += tNodes[i].textContent || '';
  }

  // Also handle line breaks <w:br/> and tabs <w:tab/>
  if (rNode.getElementsByTagName('w:br').length > 0) {
    rawText += ' ';
  }
  if (rNode.getElementsByTagName('w:tab').length > 0) {
    rawText += ' ';
  }

  if (!rawText) return '';

  let formatted = escapeHtml(rawText);
  if (isBold) formatted = `<b>${formatted}</b>`;
  if (isItalic) formatted = `<i>${formatted}</i>`;
  if (isUnderline) formatted = `<u>${formatted}</u>`;
  if (isStrike) formatted = `<s>${formatted}</s>`;
  if (isSuperscript) formatted = `<sup>${formatted}</sup>`;
  if (isSubscript) formatted = `<sub>${formatted}</sub>`;

  return formatted;
}

function parseHyperlink(linkNode: Element, relsMap?: Map<string, DocxRelationship>): string {
  const rId = linkNode.getAttribute('r:id') || '';
  let href = '';
  if (rId && relsMap && relsMap.has(rId)) {
    href = relsMap.get(rId)!.target;
  }

  let text = '';
  const rNodes = linkNode.getElementsByTagName('w:r');
  for (let i = 0; i < rNodes.length; i++) {
    text += parseRun(rNodes[i]);
  }

  if (!text) return '';
  if (href) {
    return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${text}</a>`;
  }
  return text;
}

function hasPrElement(rPr: Element | undefined, tagName: string): boolean {
  if (!rPr) return false;
  const els = rPr.getElementsByTagName(tagName);
  if (els.length === 0) return false;
  const val = els[0].getAttribute('w:val');
  return val === null || val === '1' || val === 'true' || val === 'single';
}
