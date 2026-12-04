import { DocxRunFormatting, DocxStyle } from '../types/docxTypes';

/**
 * Parses word/styles.xml to index all paragraph and character styles,
 * detecting semantic classifications (headings, title, authors, abstract, blockquote)
 * and resolving inherited run formatting (bold, italic, underline, strike) along basedOn chains.
 */
export function parseDocxStylesXml(stylesXmlText: string): Map<string, DocxStyle> {
  const stylesMap = new Map<string, DocxStyle>();
  if (!stylesXmlText) return stylesMap;

  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(stylesXmlText, 'application/xml');
  const styleNodes = xmlDoc.getElementsByTagName('w:style');

  for (let i = 0; i < styleNodes.length; i++) {
    const node = styleNodes[i];
    const styleId = node.getAttribute('w:styleId') || '';
    if (!styleId) continue;

    const type = node.getAttribute('w:type') || 'paragraph';

    // Get style name
    const nameEl = node.getElementsByTagName('w:name')[0];
    const name = nameEl?.getAttribute('w:val') || styleId;

    // Get basedOn
    const basedOnEl = node.getElementsByTagName('w:basedOn')[0];
    const basedOn = basedOnEl?.getAttribute('w:val') || undefined;

    const nameLower = name.toLowerCase();
    const idLower = styleId.toLowerCase();

    // Check heading level
    let isHeading = false;
    let headingLevel: number | undefined;

    const headingMatch = nameLower.match(/heading\s*(\d)/) || idLower.match(/heading\s*(\d)/);
    if (headingMatch) {
      isHeading = true;
      headingLevel = parseInt(headingMatch[1], 10);
    } else if (nameLower === 'heading' || idLower === 'heading') {
      isHeading = true;
      headingLevel = 1;
    }

    const isTitle = idLower === 'title' || nameLower === 'title' || nameLower.includes('article title') || nameLower.includes('paper title');
    const isSubtitle = idLower === 'subtitle' || nameLower === 'subtitle' || nameLower.includes('author') || idLower.includes('author');
    const isAbstract = idLower === 'abstract' || nameLower === 'abstract' || nameLower.includes('abstract');
    const isQuote = idLower === 'quote' || nameLower === 'quote' || idLower.includes('blockquote') || nameLower.includes('block text') || nameLower.includes('quote') || idLower.includes('quote');
    const isCaption = idLower === 'caption' || nameLower === 'caption' || idLower.includes('caption') || nameLower.includes('caption');

    // Read direct child <w:rPr> of <w:style> (ignoring <w:pPr><w:rPr> paragraph mark formatting)
    const directRPr = findDirectChild(node, 'w:rpr');
    const isHyperlinkStyle = idLower === 'hyperlink' || idLower === 'followedhyperlink';
    const runFormatting = extractRunFormatting(directRPr, isHyperlinkStyle);

    stylesMap.set(styleId, {
      styleId,
      name,
      type,
      basedOn,
      isHeading,
      headingLevel,
      isTitle,
      isSubtitle,
      isAbstract,
      isQuote,
      isCaption,
      runFormatting,
    });
  }

  // Resolve basedOn inheritance for runFormatting across all styles
  const resolvedCache = new Map<string, DocxRunFormatting | undefined>();
  for (const styleId of stylesMap.keys()) {
    const resolved = resolveInheritedRunFormatting(styleId, stylesMap, resolvedCache, new Set());
    const style = stylesMap.get(styleId)!;
    style.runFormatting = resolved;
  }

  return stylesMap;
}

function findDirectChild(parent: Element, lowerTagName: string): Element | undefined {
  for (let child = parent.firstElementChild; child !== null; child = child.nextElementSibling) {
    if (child.nodeName.toLowerCase() === lowerTagName) {
      return child;
    }
  }
  return undefined;
}

function readTriStateToggle(rPr: Element, tagName: string): boolean | undefined {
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

function readTriStateUnderline(rPr: Element): boolean | undefined {
  const els = rPr.getElementsByTagName('w:u');
  if (els.length === 0) return undefined;
  const val = els[0].getAttribute('w:val')?.toLowerCase();
  if (val === 'none' || val === '0' || val === 'false') return false;
  return true;
}

function extractRunFormatting(rPr: Element | undefined, skipUnderline: boolean): DocxRunFormatting | undefined {
  if (!rPr) return undefined;

  const bold = readTriStateToggle(rPr, 'w:b') ?? readTriStateToggle(rPr, 'w:bCs');
  const italic = readTriStateToggle(rPr, 'w:i') ?? readTriStateToggle(rPr, 'w:iCs');
  const underline = skipUnderline ? undefined : readTriStateUnderline(rPr);
  const strike = readTriStateToggle(rPr, 'w:strike');

  if (bold === undefined && italic === undefined && underline === undefined && strike === undefined) {
    return undefined;
  }

  return { bold, italic, underline, strike };
}

function resolveInheritedRunFormatting(
  styleId: string,
  stylesMap: Map<string, DocxStyle>,
  cache: Map<string, DocxRunFormatting | undefined>,
  visiting: Set<string>
): DocxRunFormatting | undefined {
  if (cache.has(styleId)) return cache.get(styleId);
  if (visiting.has(styleId)) return undefined;

  const style = stylesMap.get(styleId);
  if (!style) return undefined;

  visiting.add(styleId);
  const parentFmt = style.basedOn
    ? resolveInheritedRunFormatting(style.basedOn, stylesMap, cache, visiting)
    : undefined;
  visiting.delete(styleId);

  const ownFmt = style.runFormatting;
  if (!parentFmt && !ownFmt) {
    cache.set(styleId, undefined);
    return undefined;
  }

  const merged: DocxRunFormatting = {
    bold: ownFmt?.bold !== undefined ? ownFmt.bold : parentFmt?.bold,
    italic: ownFmt?.italic !== undefined ? ownFmt.italic : parentFmt?.italic,
    underline: ownFmt?.underline !== undefined ? ownFmt.underline : parentFmt?.underline,
    strike: ownFmt?.strike !== undefined ? ownFmt.strike : parentFmt?.strike,
  };
  cache.set(styleId, merged);
  return merged;
}
