import JSZip from 'jszip';
import { ParsedPaper } from '../../../shared/types/galleyTypes';
import { parseDocxStylesXml } from './docxStylesParser';
import { parseDocxRelationshipsXml, extractDocxMedia } from './docxMediaExtractor';
import { parseDocxFootnotesXml } from './docxFootnotesParser';
import { parseDocxMetadata } from './docxMetadataParser';
import { parseDocxDocumentXml } from './docxDocumentParser';

/**
 * Main entry point for client-side .docx manuscript parsing.
 * Extracts structured text, headings, formatting (italics, bold, underline),
 * bidirectional footnotes, embedded figures, tables, and metadata.
 */
export async function parseDocxGalleyFile(file: File): Promise<ParsedPaper> {
  const arrayBuffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(arrayBuffer);

  // Read XML files from zip
  const documentXmlText = await readZipTextFile(zip, 'word/document.xml');
  const stylesXmlText = await readZipTextFile(zip, 'word/styles.xml');
  const footnotesXmlText = await readZipTextFile(zip, 'word/footnotes.xml');
  const relsXmlText = await readZipTextFile(zip, 'word/_rels/document.xml.rels');
  const coreXmlText = await readZipTextFile(zip, 'docProps/core.xml');
  const appXmlText = await readZipTextFile(zip, 'docProps/app.xml');

  // Parse styles and relationships
  const stylesMap = parseDocxStylesXml(stylesXmlText || '');
  const relsMap = parseDocxRelationshipsXml(relsXmlText || '');

  // Extract embedded media / images
  const mediaMap = await extractDocxMedia(zip, relsMap);

  // Parse footnotes
  const footnotes = parseDocxFootnotesXml(footnotesXmlText || '', relsMap, stylesMap);

  // Parse metadata
  const metadata = parseDocxMetadata(coreXmlText, appXmlText);

  // Parse document content
  const docBody = parseDocxDocumentXml(
    documentXmlText || '',
    stylesMap,
    relsMap,
    mediaMap,
    footnotes
  );

  const fallbackTitle = file.name.replace(/\.docx$/i, '').replace(/[-_]+/g, ' ');
  const finalTitle = docBody.title || metadata.title || fallbackTitle;

  const authors = docBody.authors.length > 0
    ? docBody.authors
    : metadata.creator
    ? [metadata.creator]
    : ['Academic Author(s)'];

  const wordCount = metadata.wordCount || docBody.rawText.split(/\s+/).filter(Boolean).length;
  const pageCount = metadata.pageCount || Math.max(1, Math.ceil(wordCount / 500));

  return {
    fileName: file.name,
    fileSizeBytes: file.size,
    pageCount,
    title: finalTitle,
    authors,
    abstract: docBody.abstract,
    keywords: docBody.keywords,
    sections: docBody.sections.length > 0
      ? docBody.sections
      : [{ heading: 'Article Body', paragraphs: [{ text: docBody.rawText || file.name, isBlockQuote: false }] }],
    footnotes,
    figures: docBody.figures,
    rawText: docBody.rawText,
  };
}

async function readZipTextFile(zip: JSZip, path: string): Promise<string | undefined> {
  const file = zip.file(path);
  if (!file) return undefined;
  try {
    return await file.async('text');
  } catch (e) {
    console.warn(`Could not read ${path} from DOCX zip:`, e);
    return undefined;
  }
}
