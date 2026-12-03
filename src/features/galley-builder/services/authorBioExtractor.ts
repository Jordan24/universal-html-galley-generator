import { AuthorMetadata, ParsedPaper } from '../../../shared/types/galleyTypes';
import { normalizeAuthorName } from '../../../shared/utils/orcidUtils';
import { stripTags } from '../../../shared/utils/stringUtils';
import { decodeHtmlEntities } from '../../../shared/utils/authorBioUtils';

const BIO_SECTION_HEADING_PATTERN =
  /^(?:author\s+biograph(?:y|ies)|author\s+bios?|biograph(?:y|ies)|biographical\s+notes?|about\s+the\s+authors?|notes?\s+on\s+(?:the\s+)?contributors?|contributor\s+(?:biograph(?:y|ies)|notes?))$/i;

const REFERENCE_SECTION_HEADING_PATTERN =
  /^(?:references|bibliography|works\s+cited|sources|newspapers|archives|archival\s+sources|primary\s+sources|secondary\s+sources|appendix|appendices|endnotes|footnotes)$/i;

const HONORIFIC_PREFIX_PATTERN = /^(?:(?:dr|prof|professor|mr|ms|mrs)\.?\s+)+/i;
const INLINE_BIO_LABEL_PATTERN =
  /^(?:author\s+biograph(?:y|ies)|author\s+bio|biograph(?:y|ies)|about\s+the\s+author|bio)\s*[:\-–—]\s*/i;

const BIO_PREDICATE_PATTERN =
  /^(?:\([^)]{1,40}\)\s*)?(?:,?\s*(?:Ph\.?D\.?|M\.?D\.?|J\.?D\.?|Ed\.?D\.?|D\.?Phil\.?)\s*,?\s*)?(?:is\b|was\b|holds\b|teaches\b|serves\s+as\b|works\s+as\b|received\b|earned\b|completed\b|has\s+been\b|currently\s+(?:teaches|serves|works|holds|is)\b|,\s*(?:a\s+|an\s+|the\s+)?(?:professor|assistant\s+professor|associate\s+professor|lecturer|senior\s+lecturer|fellow|postdoctoral|researcher|historian|anthropologist|sociologist|scholar|author|phd|ph\.d\.|doctoral|candidate|chair|director|dean|instructor|editor)\b)/i;

const BIO_KEYWORD_PATTERN =
  /\b(?:professor|lecturer|instructor|university|college|department|institute|faculty|school\s+of|ph\.?d\.?|doctorate|doctoral|fellow|postdoctoral|research(?:er|es)?|historian|anthropologist|sociologist|scholar|publications?|author\s+of|teaches|teaching|courses|degree|dissertation|monograph|book|fellowship|emeritus|emerita|chair|director)\b/i;

interface ParagraphCandidate {
  html: string;
  plainText: string;
  sectionIndex: number;
  paragraphIndex: number;
  sectionParagraphCount: number;
  sectionHeading: string;
  nextSectionHeading: string;
}

/**
 * Enriches authors lacking a bio (and not manually cleared) with auto-detected
 * biographies extracted from the uploaded manuscript.
 */
export function enrichAuthorsWithPaperBios(
  authors: AuthorMetadata[] | undefined,
  paper: ParsedPaper | null
): AuthorMetadata[] | undefined {
  if (!authors || authors.length === 0 || !paper) return authors;

  const extracted = extractAuthorBiosFromPaper(paper, authors);
  if (extracted.size === 0) return authors;

  return authors.map((author) => {
    if (author.bioHtml || author.bioSource === 'manual') {
      return author;
    }
    const foundBio = extracted.get(author.id);
    if (!foundBio) return author;
    return {
      ...author,
      bioHtml: foundBio,
      bioSource: 'manuscript',
    };
  });
}

/**
 * Auto-detects author biography HTML blocks from a parsed manuscript (DOCX or PDF).
 * Supports both dedicated bio sections ("About the Author", "Biography") and inline
 * bio paragraphs placed at the end of the body or before References/Bibliography.
 */
export function extractAuthorBiosFromPaper(
  paper: ParsedPaper | null,
  authors: AuthorMetadata[]
): Map<string, string> {
  const results = new Map<string, string>();
  if (!paper || !paper.sections || paper.sections.length === 0 || authors.length === 0) {
    return results;
  }

  // 1. Check explicit biography sections first
  for (const section of paper.sections) {
    const cleanHeading = decodeHtmlEntities(stripTags(section.heading || '')).trim();
    if (!cleanHeading || !BIO_SECTION_HEADING_PATTERN.test(cleanHeading)) continue;

    const sectionParagraphs = section.paragraphs
      .map((p) => (typeof p === 'string' ? p : p.text).trim())
      .filter((html) => decodeHtmlEntities(stripTags(html)).trim().length >= 25);

    if (sectionParagraphs.length === 0) continue;

    if (authors.length === 1) {
      results.set(authors[0].id, sectionParagraphs.map((html) => `<p>${html}</p>`).join('\n'));
      return results;
    }

    const unmatchedAuthors: AuthorMetadata[] = [];
    const usedParagraphIndices = new Set<number>();

    authors.forEach((author) => {
      const idx = sectionParagraphs.findIndex((html, pIdx) => {
        if (usedParagraphIndices.has(pIdx)) return false;
        const plain = decodeHtmlEntities(stripTags(html)).trim();
        return extractAfterAuthorNamePrefix(plain, author.name) !== null;
      });
      if (idx !== -1) {
        usedParagraphIndices.add(idx);
        results.set(author.id, sectionParagraphs[idx]);
      } else {
        unmatchedAuthors.push(author);
      }
    });

    const remainingParagraphs = sectionParagraphs.filter((_, idx) => !usedParagraphIndices.has(idx));
    if (unmatchedAuthors.length === remainingParagraphs.length) {
      unmatchedAuthors.forEach((author, idx) => {
        results.set(author.id, remainingParagraphs[idx]);
      });
    }
  }

  // 2. Scan manuscript paragraphs for inline biographical statements starting with each author's name
  const candidates: ParagraphCandidate[] = [];
  paper.sections.forEach((section, sectionIndex) => {
    const sectionHeading = decodeHtmlEntities(stripTags(section.heading || '')).trim();
    const nextSectionHeading = decodeHtmlEntities(
      stripTags(paper.sections[sectionIndex + 1]?.heading || '')
    ).trim();

    section.paragraphs.forEach((p, paragraphIndex) => {
      const html = (typeof p === 'string' ? p : p.text).trim();
      const plainText = decodeHtmlEntities(stripTags(html)).replace(/\s+/g, ' ').trim();
      if (plainText.length < 40 || plainText.length > 3500) return;

      candidates.push({
        html,
        plainText,
        sectionIndex,
        paragraphIndex,
        sectionParagraphCount: section.paragraphs.length,
        sectionHeading,
        nextSectionHeading,
      });
    });
  });

  for (const author of authors) {
    if (results.has(author.id)) continue;

    let bestScore = -1;
    let bestHtml: string | null = null;

    for (const candidate of candidates) {
      const afterName = extractAfterAuthorNamePrefix(candidate.plainText, author.name);
      if (afterName === null) continue;
      if (!looksLikeBioStatement(afterName, candidate.plainText, author.affiliation)) continue;

      let score = 10;
      if (REFERENCE_SECTION_HEADING_PATTERN.test(candidate.sectionHeading)) score -= 5;

      const isEndOfSection = candidate.paragraphIndex >= candidate.sectionParagraphCount - 2;
      const precedesReferences = REFERENCE_SECTION_HEADING_PATTERN.test(candidate.nextSectionHeading);
      const isLastSection = candidate.sectionIndex === paper.sections.length - 1;

      if (isEndOfSection && precedesReferences) score += 8;
      if (isEndOfSection && isLastSection) score += 6;
      if (/^\s*<(?:i|em|b|strong)\b/i.test(candidate.html)) score += 4;
      if (author.affiliation && matchesAffiliationHint(candidate.plainText, author.affiliation)) {
        score += 3;
      }

      if (score > bestScore) {
        bestScore = score;
        bestHtml = candidate.html;
      }
    }

    if (bestHtml) {
      results.set(author.id, bestHtml);
    }
  }

  return results;
}

function extractAfterAuthorNamePrefix(plainText: string, authorName: string): string | null {
  const cleanText = plainText
    .replace(INLINE_BIO_LABEL_PATTERN, '')
    .replace(HONORIFIC_PREFIX_PATTERN, '')
    .trim();
  const cleanName = authorName.replace(HONORIFIC_PREFIX_PATTERN, '').trim();

  const nameTokens = normalizeAuthorName(cleanName).split(' ').filter(Boolean);
  if (nameTokens.length < 2) return null;

  // Reject bibliography style "Last, First"
  const lastName = nameTokens[nameTokens.length - 1];
  if (new RegExp(`^${escapeRegExp(lastName)}\\s*,`, 'i').test(cleanText)) {
    return null;
  }

  const wordTokenMatches = Array.from(cleanText.matchAll(/[A-Za-zÀ-ÖØ-öø-ÿ0-9]+/g));
  if (wordTokenMatches.length < nameTokens.length + 2) return null;

  const normalizedWords = wordTokenMatches.slice(0, 10).map((m) => normalizeAuthorName(m[0]));

  // Strategy 1: Exact normalized token prefix match ("Carol C L Tsang" == "Carol C. L. Tsang")
  if (
    normalizedWords.length >= nameTokens.length &&
    nameTokens.every((token, idx) => normalizedWords[idx] === token)
  ) {
    const lastMatch = wordTokenMatches[nameTokens.length - 1];
    const endPos = (lastMatch.index ?? 0) + lastMatch[0].length;
    return cleanText.slice(endPos).replace(/^[.\s]+/, '');
  }

  // Strategy 2: First + Last match with optional middle initials or parenthetical nickname
  const firstToken = nameTokens[0];
  const lastToken = nameTokens[nameTokens.length - 1];
  const nameWithoutParens = normalizeAuthorName(cleanName.replace(/\([^)]*\)/g, ' '))
    .split(' ')
    .filter(Boolean);
  const altFirst = nameWithoutParens[0] || firstToken;
  const altLast = nameWithoutParens[nameWithoutParens.length - 1] || lastToken;

  if (normalizedWords[0] !== firstToken && normalizedWords[0] !== altFirst) {
    return null;
  }

  for (let i = 1; i < Math.min(normalizedWords.length, 6); i++) {
    if (normalizedWords[i] === lastToken || normalizedWords[i] === altLast) {
      const middleWords = normalizedWords.slice(1, i);
      const validMiddle = middleWords.every((w) => w.length === 1 || nameTokens.includes(w));
      if (validMiddle) {
        const lastMatch = wordTokenMatches[i];
        const endPos = (lastMatch.index ?? 0) + lastMatch[0].length;
        return cleanText.slice(endPos).replace(/^[.\s]+/, '');
      }
    }
  }

  return null;
}

function looksLikeBioStatement(
  afterNameText: string,
  fullPlainText: string,
  affiliation?: string
): boolean {
  if (!BIO_PREDICATE_PATTERN.test(afterNameText)) return false;
  if (BIO_KEYWORD_PATTERN.test(fullPlainText)) return true;
  if (affiliation && matchesAffiliationHint(fullPlainText, affiliation)) return true;
  return false;
}

function matchesAffiliationHint(text: string, affiliation: string): boolean {
  const normText = normalizeAuthorName(text);
  const normAff = normalizeAuthorName(affiliation);
  if (!normAff || normAff.length < 4) return false;
  if (normText.includes(normAff)) return true;

  const significantTokens = normAff
    .split(' ')
    .filter((t) => t.length >= 4 && !['university', 'college', 'institute', 'school', 'department'].includes(t));
  return significantTokens.length > 0 && significantTokens.every((t) => normText.includes(t));
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
