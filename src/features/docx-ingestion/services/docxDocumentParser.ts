import { PaperSection, ParsedFigure, FootnoteItem } from '../../../shared/types/galleyTypes';
import { DocxStyle, DocxRelationship, DocxMedia } from '../types/docxTypes';
import { linkifyHtml } from '../../../shared/utils/linkifier';
import {
  ABSTRACT_LABEL_PATTERN,
  KEYWORDS_LABEL_PATTERN,
  cleanUpHtmlTags,
  isKeywordsPrefix,
  stripLeadingLabel,
  stripTags,
} from '../../../shared/utils/stringUtils';
import { isSectionHeading } from '../../pdf-ingestion/services/headingDetector';
import { parseDocxTable } from './docxTableParser';
import { parseRun, parseHyperlink, extractDrawingMediaList } from './docxRunParser';
import { extractDocxFigures, RawDocxParagraph } from './docxFigureExtractor';

export interface ParsedDocxBody {
  title: string;
  authors: string[];
  abstract: string;
  keywords?: string;
  sections: PaperSection[];
  figures: ParsedFigure[];
  rawText: string;
}

/**
 * Parses word/document.xml to extract article title, authors, abstract,
 * hierarchical sections, blockquotes, inline images/figures, and links.
 */
export function parseDocxDocumentXml(
  documentXmlText: string,
  stylesMap: Map<string, DocxStyle>,
  relsMap: Map<string, DocxRelationship>,
  mediaMap: Map<string, DocxMedia>,
  footnotes: FootnoteItem[]
): ParsedDocxBody {
  if (!documentXmlText) {
    return { title: '', authors: [], abstract: '', sections: [], figures: [], rawText: '' };
  }

  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(documentXmlText, 'application/xml');
  const bodyEl = xmlDoc.getElementsByTagName('w:body')[0];
  if (!bodyEl) {
    return { title: '', authors: [], abstract: '', sections: [], figures: [], rawText: '' };
  }

  const footnotesMap = new Map<number, FootnoteItem>(footnotes.map((fn) => [fn.id, fn]));
  const rawParagraphs: RawDocxParagraph[] = [];

  for (let child = bodyEl.firstElementChild; child !== null; child = child.nextElementSibling) {
    const nodeName = child.nodeName.toLowerCase();

    if (nodeName === 'w:p') {
      const pInfo = parseParagraph(child, stylesMap, relsMap, mediaMap, footnotesMap);
      if (pInfo.html.trim() || (pInfo.drawingMedia && pInfo.drawingMedia.length > 0)) {
        rawParagraphs.push(pInfo);
      }
    } else if (nodeName === 'w:tbl') {
      const { tableHtml, tableMedia } = parseDocxTable(
        child,
        stylesMap,
        relsMap,
        mediaMap,
        (rNode, rels, media) => parseRun(rNode, rels, media, footnotesMap, stylesMap)
      );
      if (tableHtml.trim() || tableMedia.length > 0) {
        rawParagraphs.push({
          html: tableHtml,
          plainText: stripTags(tableHtml),
          drawingMedia: tableMedia.length > 0 ? tableMedia : undefined,
          isQuote: false,
          isTable: true,
        });
      }
    }
  }

  const { figures, figureAnchors, captionParagraphIndices, mediaOnlyParagraphIndices } = extractDocxFigures(rawParagraphs);

  return assembleDocxStructure(rawParagraphs, figures, figureAnchors, captionParagraphIndices, mediaOnlyParagraphIndices);
}

function parseParagraph(
  pNode: Element,
  stylesMap: Map<string, DocxStyle>,
  relsMap: Map<string, DocxRelationship>,
  mediaMap: Map<string, DocxMedia>,
  footnotesMap?: Map<number, FootnoteItem>
): RawDocxParagraph {
  const pPr = pNode.getElementsByTagName('w:pPr')[0];
  const pStyleEl = pPr?.getElementsByTagName('w:pStyle')[0];
  const styleId = pStyleEl?.getAttribute('w:val') || '';
  const styleInfo = stylesMap.get(styleId);

  const indEl = pPr?.getElementsByTagName('w:ind')[0];
  const leftInd = parseInt(indEl?.getAttribute('w:left') || '0', 10);
  const isIndentedQuote = leftInd >= 360;

  let html = '';

  for (let child = pNode.firstElementChild; child !== null; child = child.nextElementSibling) {
    const name = child.nodeName.toLowerCase();
    if (name === 'w:r') {
      const { runHtml } = parseRun(child, relsMap, mediaMap, footnotesMap, stylesMap, styleId);
      html += runHtml;
    } else if (name === 'w:hyperlink') {
      html += parseHyperlink(child, relsMap, mediaMap, footnotesMap, stylesMap, styleId);
    }
  }

  const drawingMedia = extractDrawingMediaList(pNode, mediaMap);
  const plainText = stripTags(html).trim();

  return {
    html: cleanUpHtmlTags(html),
    plainText,
    styleId,
    isHeading: styleInfo?.isHeading || (!styleId && isSectionHeading(plainText)),
    headingLevel: styleInfo?.headingLevel,
    isTitle: styleInfo?.isTitle,
    isSubtitle: styleInfo?.isSubtitle,
    isAbstract: styleInfo?.isAbstract,
    isQuote: styleInfo?.isQuote || isIndentedQuote,
    isCaption: styleInfo?.isCaption,
    drawingMedia: drawingMedia.length > 0 ? drawingMedia : undefined,
  };
}

function assembleDocxStructure(
  rawParagraphs: RawDocxParagraph[],
  figures: ParsedFigure[],
  figureAnchors: Map<number, ParsedFigure[]>,
  captionParagraphIndices: Set<number>,
  mediaOnlyParagraphIndices: Set<number>
): ParsedDocxBody {
  let title = '';
  const authors: string[] = [];
  let abstract = '';
  let keywords = '';
  const sections: PaperSection[] = [];
  let currentSection: PaperSection | null = null;
  let mode: 'HEADER' | 'ABSTRACT' | 'KEYWORDS' | 'BODY' = 'HEADER';

  const appendAnchoredFigures = (paragraphIndex: number) => {
    const anchored = figureAnchors.get(paragraphIndex);
    if (!anchored || anchored.length === 0) return;
    if (!currentSection) {
      currentSection = { heading: undefined, paragraphs: [] };
    }
    anchored.forEach((fig) => {
      currentSection!.paragraphs.push({
        text: '',
        figureId: fig.id,
      });
    });
  };

  for (let i = 0; i < rawParagraphs.length; i++) {
    // Emit anchored figures and skip consumed caption/media-only paragraphs
    if (captionParagraphIndices.has(i) || mediaOnlyParagraphIndices.has(i)) {
      appendAnchoredFigures(i);
      continue;
    }

    const p = rawParagraphs[i];
    const plain = p.plainText;
    const plainLower = plain.toLowerCase();

    // Skip empty paragraphs
    if (!p.html.trim() && !plain) {
      appendAnchoredFigures(i);
      continue;
    }

    if (mode === 'HEADER') {
      if (p.isTitle || (!title && p.isHeading && i === 0)) {
        title = plain;
        appendAnchoredFigures(i);
        continue;
      }
      if (p.isSubtitle || (title && !abstract && plain.length < 150 && !plainLower.startsWith('abstract'))) {
        authors.push(plain);
        appendAnchoredFigures(i);
        continue;
      }
    }

    if (plainLower.startsWith('abstract') || p.isAbstract) {
      mode = 'ABSTRACT';
      const content = stripLeadingLabel(p.html, ABSTRACT_LABEL_PATTERN);
      if (content) abstract += (abstract ? ' ' : '') + content;
      appendAnchoredFigures(i);
      continue;
    }

    if (mode === 'ABSTRACT') {
      if (isKeywordsPrefix(plain)) {
        const kw = stripLeadingLabel(p.html, KEYWORDS_LABEL_PATTERN);
        if (kw) {
          keywords = kw;
          mode = 'BODY';
        } else {
          mode = 'KEYWORDS';
        }
        appendAnchoredFigures(i);
        continue;
      }
      if (p.isHeading || isSectionHeading(plain)) {
        mode = 'BODY';
      } else {
        abstract += (abstract ? '<br><br>' : '') + p.html;
        appendAnchoredFigures(i);
        continue;
      }
    }

    if (mode === 'KEYWORDS') {
      if (p.isHeading || isSectionHeading(plain)) {
        mode = 'BODY';
      } else {
        keywords = p.html;
        mode = 'BODY';
        appendAnchoredFigures(i);
        continue;
      }
    }

    if (p.isHeading || isSectionHeading(plain)) {
      mode = 'BODY';
      if (currentSection) sections.push(currentSection);
      currentSection = { heading: plain, paragraphs: [] };
      appendAnchoredFigures(i);
      continue;
    }

    if (!currentSection) {
      currentSection = { heading: undefined, paragraphs: [] };
    }

    currentSection.paragraphs.push({
      text: linkifyHtml(p.html),
      isBlockQuote: p.isQuote,
    });
    appendAnchoredFigures(i);
  }

  if (currentSection) sections.push(currentSection);

  const fullAbstract = linkifyHtml(cleanUpHtmlTags(abstract));
  const fullKeywords = keywords ? linkifyHtml(cleanUpHtmlTags(keywords)) : undefined;

  const rawText = rawParagraphs.map(p => p.plainText).join('\n\n');

  return {
    title,
    authors: authors.length > 0 ? authors : [],
    abstract: fullAbstract,
    keywords: fullKeywords,
    sections,
    figures,
    rawText,
  };
}
