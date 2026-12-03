import { DocxStyle } from '../types/docxTypes';

/**
 * Parses word/styles.xml to index all paragraph and character styles,
 * detecting semantic classifications (headings, title, authors, abstract, blockquote).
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
    });
  }

  return stylesMap;
}
