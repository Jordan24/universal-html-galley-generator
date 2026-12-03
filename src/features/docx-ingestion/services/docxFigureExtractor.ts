import { ParsedFigure } from '../../../shared/types/galleyTypes';
import { DocxMedia } from '../types/docxTypes';
import { linkifyHtml } from '../../../shared/utils/linkifier';
import { cleanUpHtmlTags, stripTags } from '../../../shared/utils/stringUtils';
import { isSectionHeading } from '../../pdf-ingestion/services/headingDetector';

export interface RawDocxParagraph {
  html: string;
  plainText: string;
  styleId?: string;
  isHeading?: boolean;
  headingLevel?: number;
  isTitle?: boolean;
  isSubtitle?: boolean;
  isAbstract?: boolean;
  isQuote?: boolean;
  isCaption?: boolean;
  drawingMedia?: DocxMedia[];
  isTable?: boolean;
}

export interface ExtractedDocxFiguresResult {
  figures: ParsedFigure[];
  captionParagraphIndices: Set<number>;
  mediaOnlyParagraphIndices: Set<number>;
}

/**
 * Extracts figures from DOCX paragraphs, grouping concurrent/adjacent images
 * into a single figure with side-by-side display (dataUrls: string[]) to match PDF processing.
 */
export function extractDocxFigures(rawParagraphs: RawDocxParagraph[]): ExtractedDocxFiguresResult {
  const figures: ParsedFigure[] = [];
  const captionParagraphIndices = new Set<number>();
  const mediaOnlyParagraphIndices = new Set<number>();
  const consumedParagraphIndices = new Set<number>();
  let figureCounter = 1;

  for (let i = 0; i < rawParagraphs.length; i++) {
    if (consumedParagraphIndices.has(i)) continue;
    const p = rawParagraphs[i];

    // Case 1: Image(s) found at paragraph i
    if (p.drawingMedia && p.drawingMedia.length > 0) {
      const { clusterMedia, nextIdx } = collectMediaCluster(rawParagraphs, i, consumedParagraphIndices, mediaOnlyParagraphIndices);
      let matchedCaptionHtml = '';
      let matchedAltText = '';
      let explicitFigNum: number | undefined;

      // Check if caption follows images
      if (nextIdx < rawParagraphs.length) {
        const capInfo = checkIsFigureCaption(rawParagraphs[nextIdx]);
        if (capInfo.isCaption) {
          explicitFigNum = capInfo.figNumber;
          const res = collectCaptionAndContinuations(rawParagraphs, nextIdx);
          matchedCaptionHtml = res.fullCaptionHtml;
          matchedAltText = res.fullAltText;
          res.consumedIndices.forEach(idx => {
            captionParagraphIndices.add(idx);
            consumedParagraphIndices.add(idx);
          });
        }
      }

      // If no caption after, check if previous non-empty paragraph was a caption
      if (!matchedCaptionHtml) {
        let prev = i - 1;
        while (prev >= 0 && !rawParagraphs[prev].plainText.trim() && !rawParagraphs[prev].isHeading) prev--;
        if (prev >= 0 && !consumedParagraphIndices.has(prev)) {
          const capInfo = checkIsFigureCaption(rawParagraphs[prev]);
          if (capInfo.isCaption) {
            explicitFigNum = capInfo.figNumber;
            const res = collectCaptionAndContinuations(rawParagraphs, prev);
            matchedCaptionHtml = res.fullCaptionHtml;
            matchedAltText = res.fullAltText;
            res.consumedIndices.forEach(idx => {
              captionParagraphIndices.add(idx);
              consumedParagraphIndices.add(idx);
            });
          }
        }
      }

      const figNum = explicitFigNum !== undefined ? explicitFigNum : figureCounter;
      figures.push(createParsedFigure(figNum, clusterMedia, matchedCaptionHtml, matchedAltText));
      figureCounter = Math.max(figureCounter + 1, figNum + 1);
      continue;
    }

    // Case 2: Caption found before images
    const capInfo = checkIsFigureCaption(p);
    if (capInfo.isCaption) {
      let nextMediaIdx = -1;
      for (let k = i + 1; k < rawParagraphs.length; k++) {
        const cand = rawParagraphs[k];
        if (cand.drawingMedia && cand.drawingMedia.length > 0) {
          nextMediaIdx = k;
          break;
        }
        if (cand.plainText.trim() || cand.isHeading || cand.isTable) break;
      }

      if (nextMediaIdx !== -1) {
        const res = collectCaptionAndContinuations(rawParagraphs, i);
        res.consumedIndices.forEach(idx => {
          captionParagraphIndices.add(idx);
          consumedParagraphIndices.add(idx);
        });

        const { clusterMedia } = collectMediaCluster(rawParagraphs, nextMediaIdx, consumedParagraphIndices, mediaOnlyParagraphIndices);
        const figNum = capInfo.figNumber !== undefined ? capInfo.figNumber : figureCounter;
        figures.push(createParsedFigure(figNum, clusterMedia, res.fullCaptionHtml, res.fullAltText));
        figureCounter = Math.max(figureCounter + 1, figNum + 1);
      }
    }
  }

  figures.sort((a, b) => (parseInt(a.id.replace('fig-', ''), 10) || 0) - (parseInt(b.id.replace('fig-', ''), 10) || 0));
  return { figures, captionParagraphIndices, mediaOnlyParagraphIndices };
}

function collectMediaCluster(
  rawParagraphs: RawDocxParagraph[],
  startIdx: number,
  consumed: Set<number>,
  mediaOnly: Set<number>
): { clusterMedia: DocxMedia[]; nextIdx: number } {
  const clusterMedia: DocxMedia[] = [];
  let curr = startIdx;

  while (curr < rawParagraphs.length) {
    const item = rawParagraphs[curr];
    if (item.drawingMedia && item.drawingMedia.length > 0) {
      clusterMedia.push(...item.drawingMedia);
      if (!item.plainText.trim()) mediaOnly.add(curr);
      consumed.add(curr);
      curr++;
    } else if (!item.plainText.trim() && !item.isHeading && !item.isTable) {
      curr++;
    } else {
      break;
    }
  }

  return { clusterMedia, nextIdx: curr };
}

function createParsedFigure(
  figNum: number,
  clusterMedia: DocxMedia[],
  captionHtml?: string,
  altText?: string
): ParsedFigure {
  const figId = `fig-${figNum}`;
  const defaultCaption = `Figure ${figNum}`;
  return {
    id: figId,
    caption: captionHtml || defaultCaption,
    dataUrl: clusterMedia[0].dataUrl,
    dataUrls: clusterMedia.map(m => m.dataUrl),
    altText: altText || defaultCaption,
    fileName: clusterMedia[0].fileName || `figure-${figNum}.png`,
  };
}

function checkIsFigureCaption(p: RawDocxParagraph): { isCaption: boolean; figNumber?: number } {
  if (p.isHeading || p.isTitle || p.isSubtitle || p.isAbstract) return { isCaption: false };
  const plain = p.plainText.trim();
  if (!plain || plain.length > 500) return { isCaption: false };

  if (p.isCaption || (p.styleId && /caption/i.test(p.styleId))) {
    const match = plain.match(/^(?:fig(?:ure)?|photo|image|plate|chart|diagram)\.?\s*(\d+)/i);
    return { isCaption: true, figNumber: match ? parseInt(match[1], 10) : undefined };
  }

  const match = plain.match(/^(?:fig(?:ure)?|photo|image|plate|chart|diagram)\.?\s*(\d*)(?:[\:\.\-\s—–]+(.*))?$/i);
  if (match) {
    return { isCaption: true, figNumber: match[1] ? parseInt(match[1], 10) : undefined };
  }
  return { isCaption: false };
}

function collectCaptionAndContinuations(
  rawParagraphs: RawDocxParagraph[],
  startIdx: number
): { fullCaptionHtml: string; fullAltText: string; consumedIndices: number[] } {
  const consumedIndices: number[] = [startIdx];
  const startP = rawParagraphs[startIdx];
  let captionHtml = linkifyHtml(cleanUpHtmlTags(startP.html));
  let plainAltText = startP.plainText.trim();

  let nextIdx = startIdx + 1;
  while (nextIdx < rawParagraphs.length) {
    const nextP = rawParagraphs[nextIdx];
    if (isContinuationParagraph(nextP, plainAltText)) {
      captionHtml += ' ' + linkifyHtml(cleanUpHtmlTags(nextP.html));
      plainAltText += ' ' + nextP.plainText.trim();
      consumedIndices.push(nextIdx);
      nextIdx++;
    } else {
      break;
    }
  }

  return { fullCaptionHtml: captionHtml, fullAltText: plainAltText, consumedIndices };
}

function isContinuationParagraph(p: RawDocxParagraph, currentAltText: string): boolean {
  if (p.drawingMedia && p.drawingMedia.length > 0) return false;
  if (p.isHeading || isSectionHeading(p.plainText)) return false;

  const plain = p.plainText.trim();
  if (!plain || plain.length > 350) return false;

  const prevPlain = stripTags(currentAltText).trim();
  const openCount = (prevPlain.match(/\(/g) || []).length;
  const closeCount = (prevPlain.match(/\)/g) || []).length;
  const isSource = /^\s*\(?(?:source|photo|taken|credit|image|by|\d{4})\b/i.test(plain);
  const isPanel = /^\s*(?:\([a-z]\)|[a-z]\)|\([0-9]\)|left|right|top|bottom|above|below)\b/i.test(plain);

  return (
    plain.startsWith('(') ||
    plain.endsWith(')') ||
    isSource ||
    isPanel ||
    openCount > closeCount ||
    prevPlain.endsWith('-') ||
    prevPlain.endsWith('—') ||
    (!/[.!?:]$/.test(prevPlain) && plain.length < 200)
  );
}
