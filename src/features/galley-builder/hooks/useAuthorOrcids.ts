import { useState, useEffect, useCallback, useRef } from 'react';
import { AuthorMetadata, ParsedPaper, ScrapedTemplate } from '../../../shared/types/galleyTypes';
import { lookupAuthorOrcid } from '../../journal-scraper/services/orcidLookup';
import { normalizeAuthorName, normalizeOrcidUrl } from '../../../shared/utils/orcidUtils';
import { formatPlainTextBioToHtml } from '../../../shared/utils/authorBioUtils';
import { enrichAuthorsWithPaperBios } from '../services/authorBioExtractor';
import { stripTags } from '../../../shared/utils/stringUtils';

export type OrcidLookupState = 'idle' | 'loading' | 'found' | 'not-found';

export interface UseAuthorOrcidsResult {
  authors: AuthorMetadata[];
  lookupStatus: Record<string, OrcidLookupState>;
  updateAuthorOrcid: (authorId: string, orcidInput: string) => void;
  updateAuthorBio: (authorId: string, bioText: string) => void;
  retryAuthorLookup: (authorId: string) => Promise<void>;
}

/**
 * Derives structured author metadata from the scraped journal template (preferred)
 * or uploaded manuscript, automatically looks up missing ORCID iDs via OpenAlex/ORCID,
 * extracts author biographies from the page or manuscript, and allows manual overrides.
 */
export function useAuthorOrcids(
  parsedPaper: ParsedPaper | null,
  scrapedTemplate: ScrapedTemplate | null
): UseAuthorOrcidsResult {
  const [authors, setAuthors] = useState<AuthorMetadata[]>([]);
  const [lookupStatus, setLookupStatus] = useState<Record<string, OrcidLookupState>>({});
  const manualOverridesRef = useRef<Map<string, string | undefined>>(new Map());
  const manualBioOverridesRef = useRef<Map<string, string | undefined>>(new Map());

  useEffect(() => {
    const rawBaseAuthors = deriveBaseAuthors(parsedPaper, scrapedTemplate);
    const baseAuthors = enrichAuthorsWithPaperBios(rawBaseAuthors, parsedPaper) || [];

    if (baseAuthors.length === 0) {
      setAuthors([]);
      setLookupStatus({});
      return;
    }

    // Apply any user manual overrides matching by normalized name
    const mergedAuthors = baseAuthors.map((author) => {
      const nameKey = normalizeAuthorName(author.name);
      let next: AuthorMetadata = author;
      if (manualOverridesRef.current.has(nameKey)) {
        next = {
          ...next,
          orcid: manualOverridesRef.current.get(nameKey),
          orcidSource: 'manual',
        };
      }
      if (manualBioOverridesRef.current.has(nameKey)) {
        next = {
          ...next,
          bioHtml: manualBioOverridesRef.current.get(nameKey),
          bioSource: 'manual',
        };
      }
      return next;
    });

    setAuthors(mergedAuthors);

    const initialStatus: Record<string, OrcidLookupState> = {};
    mergedAuthors.forEach((a) => {
      if (a.orcid) {
        initialStatus[a.id] = 'found';
      } else if (a.orcidSource === 'manual') {
        initialStatus[a.id] = 'idle';
      } else {
        initialStatus[a.id] = 'loading';
      }
    });
    setLookupStatus(initialStatus);

    const authorsToLookup = mergedAuthors.filter((a) => !a.orcid && a.orcidSource !== 'manual');
    if (authorsToLookup.length === 0) return;

    const controller = new AbortController();
    let isCancelled = false;

    authorsToLookup.forEach((author) => {
      lookupAuthorOrcid(author.name, author.affiliation, controller.signal)
        .then((foundOrcid) => {
          if (isCancelled) return;
          const nameKey = normalizeAuthorName(author.name);
          // Do not overwrite if user manually edited while lookup was in flight
          if (manualOverridesRef.current.has(nameKey)) return;

          if (foundOrcid) {
            setAuthors((prev) =>
              prev.map((item) =>
                item.id === author.id
                  ? { ...item, orcid: foundOrcid, orcidSource: 'auto' }
                  : item
              )
            );
            setLookupStatus((prev) => ({ ...prev, [author.id]: 'found' }));
          } else {
            setLookupStatus((prev) => ({ ...prev, [author.id]: 'not-found' }));
          }
        })
        .catch(() => {
          if (!isCancelled) {
            setLookupStatus((prev) => ({ ...prev, [author.id]: 'not-found' }));
          }
        });
    });

    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, [parsedPaper, scrapedTemplate]);

  const updateAuthorOrcid = useCallback((authorId: string, orcidInput: string) => {
    const trimmed = orcidInput.trim();
    const normalized = trimmed ? normalizeOrcidUrl(trimmed) : undefined;

    if (trimmed && !normalized) {
      return;
    }

    setAuthors((prev) =>
      prev.map((author) => {
        if (author.id !== authorId) return author;
        manualOverridesRef.current.set(normalizeAuthorName(author.name), normalized || undefined);
        return {
          ...author,
          orcid: normalized || undefined,
          orcidSource: 'manual',
        };
      })
    );

    setLookupStatus((prev) => ({
      ...prev,
      [authorId]: normalized ? 'found' : 'idle',
    }));
  }, []);

  const updateAuthorBio = useCallback((authorId: string, bioText: string) => {
    const formattedHtml = formatPlainTextBioToHtml(bioText);
    const nextBio = formattedHtml || undefined;

    setAuthors((prev) =>
      prev.map((author) => {
        if (author.id !== authorId) return author;
        manualBioOverridesRef.current.set(normalizeAuthorName(author.name), nextBio);
        return {
          ...author,
          bioHtml: nextBio,
          bioSource: 'manual',
        };
      })
    );
  }, []);

  const retryAuthorLookup = useCallback(async (authorId: string) => {
    const target = authors.find((a) => a.id === authorId);
    if (!target) return;

    manualOverridesRef.current.delete(normalizeAuthorName(target.name));
    setLookupStatus((prev) => ({ ...prev, [authorId]: 'loading' }));

    const foundOrcid = await lookupAuthorOrcid(target.name, target.affiliation);
    if (foundOrcid) {
      setAuthors((prev) =>
        prev.map((item) =>
          item.id === authorId
            ? { ...item, orcid: foundOrcid, orcidSource: 'auto' }
            : item
        )
      );
      setLookupStatus((prev) => ({ ...prev, [authorId]: 'found' }));
    } else {
      setLookupStatus((prev) => ({ ...prev, [authorId]: 'not-found' }));
    }
  }, [authors]);

  return {
    authors,
    lookupStatus,
    updateAuthorOrcid,
    updateAuthorBio,
    retryAuthorLookup,
  };
}

function deriveBaseAuthors(
  parsedPaper: ParsedPaper | null,
  scrapedTemplate: ScrapedTemplate | null
): AuthorMetadata[] {
  if (scrapedTemplate?.authors && scrapedTemplate.authors.length > 0) {
    return scrapedTemplate.authors;
  }

  if (parsedPaper?.authors && parsedPaper.authors.length > 0) {
    return parsedPaper.authors
      .map((raw) => stripTags(raw).trim())
      .filter((name) => Boolean(name) && name.toLowerCase() !== 'academic author(s)')
      .map((name, idx) => ({
        id: `author-${idx + 1}`,
        name,
      }));
  }

  return [];
}
