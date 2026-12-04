import { DocxRelationship, DocxMedia, DocxRunFormatting, DocxStyle } from '../types/docxTypes';
import { FootnoteItem } from '../../../shared/types/galleyTypes';
import { escapeHtml } from '../../../shared/utils/stringUtils';
import { renderSuperscriptRefHtml } from '../../galley-builder/services/footnoteAnchors';

export interface ParsedRunResult {
  runHtml: string;
  runMedia?: DocxMedia;
  runMediaList?: DocxMedia[];
}

/**
 * Parses a single <w:r> run element, extracting inline formatting
 * (bold, italic, underline, strike, super/subscripts, footnote references) and drawings.
 * Resolves OOXML style inheritance: paragraph style -> character style (w:rStyle) -> direct w:rPr.
 */
export function parseRun(
  rNode: Element,
  _relsMap: Map<string, DocxRelationship>,
  mediaMap: Map<string, DocxMedia>,
  footnotesMap?: Map<number, FootnoteItem>,
  stylesMap?: Map<string, DocxStyle>,
  paragraphStyleId?: string
): ParsedRunResult {
  const rPr = rNode.getElementsByTagName('w:rPr')[0];
  const { isBold, isItalic, isUnderline, isStrike } = resolveEffectiveRunFormatting(
    rPr,
    stylesMap,
    paragraphStyleId
  );

  const vertAlignEl = rPr?.getElementsByTagName('w:vertAlign')[0];
  const vertAlignVal = vertAlignEl?.getAttribute('w:val') || '';
  const isSuperscript = vertAlignVal === 'superscript';
  const isSubscript = vertAlignVal === 'subscript';

  const fnRefEl = rNode.getElementsByTagName('w:footnoteReference')[0];
  if (fnRefEl) {
    const fnId = parseInt(fnRefEl.getAttribute('w:id') || '0', 10);
    if (fnId > 0) {
      const matchedFn = footnotesMap?.get(fnId);
      const fnItem: FootnoteItem = matchedFn || {
        id: fnId,
        label: `${fnId}`,
        text: '',
        refAnchorId: `fnref-${fnId}`,
        footnoteAnchorId: `fn-${fnId}`,
      };
      return { runHtml: renderSuperscriptRefHtml(fnItem) };
    }
  }

  const runMediaList = extractDrawingMediaList(rNode, mediaMap);
  const runMedia = runMediaList.length > 0 ? runMediaList[0] : undefined;

  let text = '';
  const tNodes = rNode.getElementsByTagName('w:t');
  for (let i = 0; i < tNodes.length; i++) {
    text += tNodes[i].textContent || '';
  }

  if (rNode.getElementsByTagName('w:br').length > 0) text += ' ';
  if (rNode.getElementsByTagName('w:tab').length > 0) text += ' ';

  if (!text) return { runHtml: '', runMedia, runMediaList };

  let formatted = escapeHtml(text);
  if (isBold) formatted = `<b>${formatted}</b>`;
  if (isItalic) formatted = `<i>${formatted}</i>`;
  if (isUnderline) formatted = `<u>${formatted}</u>`;
  if (isStrike) formatted = `<s>${formatted}</s>`;
  if (isSuperscript) formatted = `<sup>${formatted}</sup>`;
  if (isSubscript) formatted = `<sub>${formatted}</sub>`;

  return { runHtml: formatted, runMedia, runMediaList };
}

/**
 * Parses a <w:hyperlink> element, building an accessible anchor tag if an external target URL exists.
 */
export function parseHyperlink(
  linkNode: Element,
  relsMap: Map<string, DocxRelationship>,
  mediaMap: Map<string, DocxMedia>,
  footnotesMap?: Map<number, FootnoteItem>,
  stylesMap?: Map<string, DocxStyle>,
  paragraphStyleId?: string
): string {
  const rId = linkNode.getAttribute('r:id') || '';
  const href = rId && relsMap.has(rId) ? relsMap.get(rId)!.target : '';

  let text = '';
  for (let child = linkNode.firstElementChild; child !== null; child = child.nextElementSibling) {
    if (child.nodeName.toLowerCase() === 'w:r') {
      const { runHtml } = parseRun(child, relsMap, mediaMap, footnotesMap, stylesMap, paragraphStyleId);
      text += runHtml;
    }
  }

  if (!text) return '';
  if (href) {
    return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${text}</a>`;
  }
  return text;
}

/**
 * Extracts all embedded image media from a container node (such as <w:drawing>, <w:pict>, or <w:p>)
 * using relationship maps.
 */
export function extractDrawingMediaList(
  containerNode: Element,
  mediaMap: Map<string, DocxMedia>
): DocxMedia[] {
  const list: DocxMedia[] = [];

  // 1. DrawingML images (<a:blip r:embed="..." or r:link="...">)
  const blipNodes = containerNode.getElementsByTagName('a:blip');
  for (let i = 0; i < blipNodes.length; i++) {
    const rId = blipNodes[i].getAttribute('r:embed') || blipNodes[i].getAttribute('r:link') || '';
    if (rId && mediaMap.has(rId)) {
      list.push(mediaMap.get(rId)!);
    }
  }

  // 2. VML images (<v:imagedata r:id="..." or id="...">)
  const vImagedataNodes = containerNode.getElementsByTagName('v:imagedata');
  for (let i = 0; i < vImagedataNodes.length; i++) {
    const rId =
      vImagedataNodes[i].getAttribute('r:id') ||
      vImagedataNodes[i].getAttribute('r:href') ||
      vImagedataNodes[i].getAttribute('id') ||
      '';
    if (rId && mediaMap.has(rId)) {
      list.push(mediaMap.get(rId)!);
    }
  }

  return list;
}

/**
 * Extracts the first embedded image media from a <w:drawing> or <w:pict> element.
 */
export function extractDrawingMedia(
  drawingNode: Element,
  mediaMap: Map<string, DocxMedia>
): DocxMedia | undefined {
  const list = extractDrawingMediaList(drawingNode, mediaMap);
  return list.length > 0 ? list[0] : undefined;
}

/**
 * Resolves effective bold, italic, underline, and strikethrough for a run
 * following ECMA-376 OOXML style inheritance:
 * paragraph style -> character style (w:rStyle) -> direct run w:rPr override.
 */
export function resolveEffectiveRunFormatting(
  rPr: Element | undefined,
  stylesMap?: Map<string, DocxStyle>,
  paragraphStyleId?: string
): { isBold: boolean; isItalic: boolean; isUnderline: boolean; isStrike: boolean } {
  const paraFmt: DocxRunFormatting | undefined = paragraphStyleId
    ? stylesMap?.get(paragraphStyleId)?.runFormatting
    : undefined;

  const rStyleId = rPr?.getElementsByTagName('w:rStyle')[0]?.getAttribute('w:val') || '';
  const charFmt: DocxRunFormatting | undefined = rStyleId
    ? stylesMap?.get(rStyleId)?.runFormatting
    : undefined;

  const directBold = readTriStatePr(rPr, 'w:b') ?? readTriStatePr(rPr, 'w:bCs');
  const directItalic = readTriStatePr(rPr, 'w:i') ?? readTriStatePr(rPr, 'w:iCs');
  const directUnderline = readTriStateUnderline(rPr);
  const directStrike = readTriStatePr(rPr, 'w:strike');

  return {
    isBold: resolveToggleProperty(paraFmt?.bold, charFmt?.bold, directBold),
    isItalic: resolveToggleProperty(paraFmt?.italic, charFmt?.italic, directItalic),
    isUnderline: directUnderline ?? charFmt?.underline ?? paraFmt?.underline ?? false,
    isStrike: resolveToggleProperty(paraFmt?.strike, charFmt?.strike, directStrike),
  };
}

function resolveToggleProperty(
  paraVal: boolean | undefined,
  charVal: boolean | undefined,
  directVal: boolean | undefined
): boolean {
  if (directVal !== undefined) return directVal;
  const fromPara = paraVal ?? false;
  if (charVal === undefined) return fromPara;
  // Per ECMA-376 §17.7.3, two stacked "on" toggle styles (paragraph + character) toggle off
  return charVal ? !fromPara : false;
}

function readTriStatePr(rPr: Element | undefined, tagName: string): boolean | undefined {
  if (!rPr) return undefined;
  const els = rPr.getElementsByTagName(tagName);
  if (els.length === 0) return undefined;
  const val = els[0].getAttribute('w:val')?.toLowerCase();
  if (val === undefined || val === null || val === '1' || val === 'true' || val === 'on') {
    return true;
  }
  if (val === '0' || val === 'false' || val === 'off' || val === 'none') {
    return false;
  }
  return undefined;
}

function readTriStateUnderline(rPr: Element | undefined): boolean | undefined {
  if (!rPr) return undefined;
  const els = rPr.getElementsByTagName('w:u');
  if (els.length === 0) return undefined;
  const val = els[0].getAttribute('w:val')?.toLowerCase();
  if (val === 'none' || val === '0' || val === 'false') return false;
  return true;
}

/**
 * Checks if a property element (like w:b, w:i) is truthy in OpenXML properties.
 */
export function hasPrElement(pr: Element | undefined, tagName: string): boolean {
  if (!pr) return false;
  const els = pr.getElementsByTagName(tagName);
  if (els.length === 0) return false;
  const val = els[0].getAttribute('w:val')?.toLowerCase();
  return val === undefined || val === null || val === '1' || val === 'true' || val === 'single' || val === 'on';
}
