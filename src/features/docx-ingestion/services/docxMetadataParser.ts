import { DocxMetadata } from '../types/docxTypes';

/**
 * Parses docProps/core.xml and docProps/app.xml to extract document metadata
 * such as title, author/creator, description, page count, and word count.
 */
export function parseDocxMetadata(coreXmlText?: string, appXmlText?: string): DocxMetadata {
  const metadata: DocxMetadata = {};

  if (coreXmlText) {
    try {
      const parser = new DOMParser();
      const xmlDoc = parser.parseFromString(coreXmlText, 'application/xml');

      const titleEl = xmlDoc.getElementsByTagName('dc:title')[0];
      if (titleEl?.textContent?.trim()) {
        metadata.title = titleEl.textContent.trim();
      }

      const creatorEl = xmlDoc.getElementsByTagName('dc:creator')[0];
      if (creatorEl?.textContent?.trim()) {
        metadata.creator = creatorEl.textContent.trim();
      }

      const descEl = xmlDoc.getElementsByTagName('dc:description')[0];
      if (descEl?.textContent?.trim()) {
        metadata.description = descEl.textContent.trim();
      }

      const kwEl = xmlDoc.getElementsByTagName('cp:keywords')[0];
      if (kwEl?.textContent?.trim()) {
        metadata.keywords = kwEl.textContent.trim();
      }
    } catch (e) {
      console.warn('Could not parse core.xml metadata:', e);
    }
  }

  if (appXmlText) {
    try {
      const parser = new DOMParser();
      const xmlDoc = parser.parseFromString(appXmlText, 'application/xml');

      const pagesEl = xmlDoc.getElementsByTagName('Pages')[0];
      if (pagesEl?.textContent?.trim()) {
        const pages = parseInt(pagesEl.textContent.trim(), 10);
        if (!isNaN(pages) && pages > 0) {
          metadata.pageCount = pages;
        }
      }

      const wordsEl = xmlDoc.getElementsByTagName('Words')[0];
      if (wordsEl?.textContent?.trim()) {
        const words = parseInt(wordsEl.textContent.trim(), 10);
        if (!isNaN(words) && words > 0) {
          metadata.wordCount = words;
        }
      }
    } catch (e) {
      console.warn('Could not parse app.xml metadata:', e);
    }
  }

  return metadata;
}
