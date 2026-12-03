import { AuthorMetadata } from '../../../shared/types/galleyTypes';
import { normalizeAuthorName, normalizeOrcidUrl } from '../../../shared/utils/orcidUtils';

/**
 * Extracts structured author metadata (name, affiliation, existing ORCID) from a scraped journal DOM.
 * Supports OJS Health Sciences theme, OJS Default theme, and Highwire/Dublin Core meta tags.
 */
export function extractAuthorsFromDocument(doc: Document): AuthorMetadata[] {
  const metaAuthors = extractAuthorsFromMetaTags(doc);

  // 1. OJS Health Sciences theme: ul.authors-string + .article-details-authors
  const healthSciencesAuthors = extractOjsHealthSciencesAuthors(doc, metaAuthors);
  if (healthSciencesAuthors.length > 0) {
    return healthSciencesAuthors;
  }

  // 2. OJS Default / Classic theme: .item.authors ul.authors > li
  const ojsDefaultAuthors = extractOjsDefaultAuthors(doc, metaAuthors);
  if (ojsDefaultAuthors.length > 0) {
    return ojsDefaultAuthors;
  }

  // 3. Fallback to scholarly <meta> tags (citation_author / DC.Creator.PersonalName)
  return metaAuthors;
}

function extractOjsHealthSciencesAuthors(
  doc: Document,
  metaAuthors: AuthorMetadata[]
): AuthorMetadata[] {
  const listItems = Array.from(doc.querySelectorAll('ul.authors-string > li'));
  if (listItems.length === 0) return [];

  const detailBlocks = Array.from(
    doc.querySelectorAll('.article-details-authors .article-details-author')
  );
  const authors: AuthorMetadata[] = [];

  listItems.forEach((li, index) => {
    const anchor = li.querySelector('a.author-string-href');
    const nameSpan = anchor?.querySelector('span');
    const rawName = (nameSpan?.textContent || extractTextWithoutSup(anchor || li)).trim();
    if (!rawName) return;

    const href = anchor?.getAttribute('href')?.trim() || '';
    const targetId = href.startsWith('#') && href.length > 1 ? href.slice(1) : `author-${index + 1}`;
    const detailEl = doc.getElementById(targetId) || detailBlocks[index] || null;

    const domAffiliation = detailEl
      ?.querySelector('.article-details-author-affiliation')
      ?.textContent?.trim();

    const rawOrcid =
      li.querySelector('a.orcidImage, a[href*="orcid.org"]')?.getAttribute('href') ||
      detailEl?.querySelector('.article-details-author-orcid a[href*="orcid.org"]')?.getAttribute('href') ||
      detailEl?.querySelector('a[href*="orcid.org"]')?.getAttribute('href') ||
      null;

    const metaMatch = findMatchingMetaAuthor(rawName, index, metaAuthors);
    const normalizedOrcid = normalizeOrcidUrl(rawOrcid) || metaMatch?.orcid;
    const scrapedBioHtml = extractOjsHealthSciencesAuthorBio(doc, detailEl, index);

    authors.push({
      id: targetId,
      name: rawName,
      affiliation: domAffiliation || metaMatch?.affiliation,
      orcid: normalizedOrcid || undefined,
      orcidSource: normalizedOrcid ? 'scraped' : undefined,
      bioHtml: scrapedBioHtml || undefined,
      bioSource: scrapedBioHtml ? 'scraped' : undefined,
    });
  });

  return authors;
}

function extractOjsHealthSciencesAuthorBio(
  doc: Document,
  detailEl: Element | null,
  index: number
): string | undefined {
  const bioToggle = detailEl?.querySelector('.article-details-bio-toggle');
  const rawTarget =
    bioToggle?.getAttribute('data-target')?.trim() ||
    bioToggle?.getAttribute('data-bs-target')?.trim() ||
    '';

  const modalId = rawTarget.startsWith('#')
    ? rawTarget.slice(1)
    : `authorBiographyModal${index + 1}`;

  const modalEl = doc.getElementById(modalId);
  const modalBody = modalEl?.querySelector('.modal-body');
  const rawHtml = modalBody?.innerHTML.trim();
  if (rawHtml) {
    return rawHtml;
  }

  return undefined;
}

function extractOjsDefaultAuthors(
  doc: Document,
  metaAuthors: AuthorMetadata[]
): AuthorMetadata[] {
  const listItems = Array.from(doc.querySelectorAll('.item.authors ul.authors > li'));
  if (listItems.length === 0) return [];

  const authors: AuthorMetadata[] = [];

  listItems.forEach((li, index) => {
    const rawName = li.querySelector('.name')?.textContent?.trim() || '';
    if (!rawName) return;

    const domAffiliation = li.querySelector('.affiliation')?.textContent?.trim();
    const rawOrcid = li.querySelector('.orcid a[href*="orcid.org"], a[href*="orcid.org"]')?.getAttribute('href');
    const metaMatch = findMatchingMetaAuthor(rawName, index, metaAuthors);
    const normalizedOrcid = normalizeOrcidUrl(rawOrcid) || metaMatch?.orcid;
    const scrapedBioHtml = extractOjsDefaultAuthorBio(doc, rawName);

    authors.push({
      id: `author-${index + 1}`,
      name: rawName,
      affiliation: domAffiliation || metaMatch?.affiliation,
      orcid: normalizedOrcid || undefined,
      orcidSource: normalizedOrcid ? 'scraped' : undefined,
      bioHtml: scrapedBioHtml || undefined,
      bioSource: scrapedBioHtml ? 'scraped' : undefined,
    });
  });

  return authors;
}

function extractOjsDefaultAuthorBio(doc: Document, authorName: string): string | undefined {
  const targetNorm = normalizeAuthorName(authorName);
  if (!targetNorm) return undefined;

  const bioItems = Array.from(doc.querySelectorAll('.item.author_bios .sub_item'));
  for (const item of bioItems) {
    const label = item.querySelector('.label')?.textContent?.trim() || '';
    const valueHtml = item.querySelector('.value')?.innerHTML.trim() || '';
    if (valueHtml && normalizeAuthorName(label).includes(targetNorm)) {
      return valueHtml;
    }
  }
  return undefined;
}

function extractAuthorsFromMetaTags(doc: Document): AuthorMetadata[] {
  const authors: AuthorMetadata[] = [];
  const headMetas = Array.from(doc.querySelectorAll('meta[name]'));

  let currentAuthor: AuthorMetadata | null = null;
  let authorIndex = 0;

  for (const meta of headMetas) {
    const nameAttr = (meta.getAttribute('name') || '').toLowerCase();
    const content = (meta.getAttribute('content') || '').trim();
    if (!content) continue;

    if (nameAttr === 'citation_author') {
      authorIndex += 1;
      currentAuthor = {
        id: `author-${authorIndex}`,
        name: content,
      };
      authors.push(currentAuthor);
    } else if (nameAttr === 'citation_author_institution' && currentAuthor && !currentAuthor.affiliation) {
      currentAuthor.affiliation = content;
    } else if (nameAttr === 'citation_author_orcid' && currentAuthor && !currentAuthor.orcid) {
      const normalized = normalizeOrcidUrl(content);
      if (normalized) {
        currentAuthor.orcid = normalized;
        currentAuthor.orcidSource = 'scraped';
      }
    }
  }

  if (authors.length > 0) {
    return authors;
  }

  // Fallback to Dublin Core DC.Creator.PersonalName
  const dcCreators = Array.from(doc.querySelectorAll('meta[name="DC.Creator.PersonalName"]'));
  dcCreators.forEach((meta, idx) => {
    const content = (meta.getAttribute('content') || '').trim();
    if (content) {
      authors.push({
        id: `author-${idx + 1}`,
        name: content,
      });
    }
  });

  return authors;
}

function findMatchingMetaAuthor(
  name: string,
  index: number,
  metaAuthors: AuthorMetadata[]
): AuthorMetadata | undefined {
  const normalizedTarget = normalizeAuthorName(name);
  const byName = metaAuthors.find((m) => normalizeAuthorName(m.name) === normalizedTarget);
  if (byName) return byName;
  return metaAuthors[index];
}

function extractTextWithoutSup(element: Element): string {
  const clone = element.cloneNode(true) as Element;
  clone.querySelectorAll('sup, svg').forEach((node) => node.remove());
  return clone.textContent || '';
}
