import { normalizeOrcidUrl } from '../../../shared/utils/orcidUtils';
import {
  ScoredCandidate,
  scoreAffiliationMatch,
  scoreNameMatch,
  selectBestCandidate,
  splitAuthorName,
} from './orcidScoring';

interface OpenAlexInstitution {
  display_name?: string;
}

interface OpenAlexAffiliation {
  institution?: OpenAlexInstitution;
}

interface OpenAlexAuthorResult {
  display_name?: string;
  display_name_alternatives?: string[];
  orcid?: string | null;
  works_count?: number;
  last_known_institution?: OpenAlexInstitution | null;
  last_known_institutions?: OpenAlexInstitution[];
  affiliations?: OpenAlexAffiliation[];
}

interface OpenAlexResponse {
  results?: OpenAlexAuthorResult[];
}

interface OrcidExpandedResult {
  'orcid-id'?: string;
  'given-names'?: string;
  'family-names'?: string;
  'credit-name'?: string | null;
  'other-name'?: string[];
  'institution-name'?: string[];
}

interface OrcidExpandedResponse {
  'expanded-result'?: OrcidExpandedResult[] | null;
}

/**
 * Looks up an author's canonical ORCID URL using OpenAlex (CORS-friendly) with fallback
 * to the ORCID Public API expanded-search endpoint.
 */
export async function lookupAuthorOrcid(
  name: string,
  affiliation?: string,
  signal?: AbortSignal
): Promise<string | null> {
  const cleanedName = name.trim();
  if (!cleanedName || cleanedName.toLowerCase() === 'academic author(s)') {
    return null;
  }

  const openAlexMatch = await searchOpenAlexForOrcid(cleanedName, affiliation, signal);
  if (openAlexMatch) {
    return openAlexMatch;
  }

  return await searchOrcidPublicApi(cleanedName, affiliation, signal);
}

async function searchOpenAlexForOrcid(
  name: string,
  affiliation?: string,
  signal?: AbortSignal
): Promise<string | null> {
  try {
    const url = `https://api.openalex.org/authors?search=${encodeURIComponent(name)}&per-page=10`;
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!response.ok) return null;

    const data = (await response.json()) as OpenAlexResponse;
    const results = data.results || [];
    const candidates: ScoredCandidate[] = [];

    for (const item of results) {
      const orcidUrl = normalizeOrcidUrl(item.orcid);
      if (!orcidUrl) continue;

      const namesToCheck = [
        item.display_name || '',
        ...(item.display_name_alternatives || []),
      ].filter(Boolean);

      const nameScore = Math.max(0, ...namesToCheck.map((candidateName) => scoreNameMatch(name, candidateName)));
      if (nameScore === 0) continue;

      const institutions: string[] = [];
      if (item.last_known_institution?.display_name) {
        institutions.push(item.last_known_institution.display_name);
      }
      if (item.last_known_institutions) {
        item.last_known_institutions.forEach((inst) => {
          if (inst.display_name) institutions.push(inst.display_name);
        });
      }
      if (item.affiliations) {
        item.affiliations.forEach((aff) => {
          if (aff.institution?.display_name) institutions.push(aff.institution.display_name);
        });
      }

      candidates.push({
        orcidUrl,
        nameScore,
        affiliationScore: scoreAffiliationMatch(affiliation, institutions),
        worksCount: item.works_count || 0,
      });
    }

    return selectBestCandidate(candidates, Boolean(affiliation?.trim()));
  } catch {
    return null;
  }
}

async function searchOrcidPublicApi(
  name: string,
  affiliation?: string,
  signal?: AbortSignal
): Promise<string | null> {
  const { given, family } = splitAuthorName(name);
  if (!family) return null;

  const baseQuery = given
    ? `given-names:"${escapeSolrPhrase(given)}" AND family-name:"${escapeSolrPhrase(family)}"`
    : `family-name:"${escapeSolrPhrase(family)}"`;

  const queries = affiliation?.trim()
    ? [`${baseQuery} AND affiliation-org-name:"${escapeSolrPhrase(affiliation.trim())}"`, baseQuery]
    : [baseQuery];

  for (const query of queries) {
    const results = await fetchOrcidExpandedResults(query, signal);
    if (!results || results.length === 0) continue;

    const candidates: ScoredCandidate[] = [];
    for (const item of results) {
      const orcidUrl = normalizeOrcidUrl(item['orcid-id']);
      if (!orcidUrl) continue;

      const combinedName = [item['given-names'], item['family-names']].filter(Boolean).join(' ');
      const namesToCheck = [
        combinedName,
        item['credit-name'] || '',
        ...(item['other-name'] || []),
      ].filter(Boolean);

      const nameScore = Math.max(0, ...namesToCheck.map((candidateName) => scoreNameMatch(name, candidateName)));
      if (nameScore === 0) continue;

      candidates.push({
        orcidUrl,
        nameScore,
        affiliationScore: scoreAffiliationMatch(affiliation, item['institution-name'] || []),
        worksCount: 0,
      });
    }

    const best = selectBestCandidate(candidates, Boolean(affiliation?.trim()));
    if (best) return best;
  }

  return null;
}

async function fetchOrcidExpandedResults(
  solrQuery: string,
  signal?: AbortSignal
): Promise<OrcidExpandedResult[]> {
  const endpoint = `https://pub.orcid.org/v3.0/expanded-search/?q=${encodeURIComponent(solrQuery)}&rows=10`;
  const urlsToTry = [endpoint, `https://corsproxy.io/?${encodeURIComponent(endpoint)}`];

  for (const url of urlsToTry) {
    try {
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal,
      });
      if (!response.ok) continue;

      const text = await response.text();
      if (!text.trim()) continue;

      if (text.trim().startsWith('{')) {
        const parsed = JSON.parse(text) as OrcidExpandedResponse;
        return parsed['expanded-result'] || [];
      }

      return parseOrcidExpandedXml(text);
    } catch {
      // Try next URL
    }
  }

  return [];
}

function parseOrcidExpandedXml(xmlText: string): OrcidExpandedResult[] {
  if (typeof DOMParser === 'undefined') return [];
  try {
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
    const nodes = Array.from(doc.getElementsByTagName('*')).filter((el) =>
      el.localName === 'expanded-result'
    );
    return nodes.map((node) => {
      const getText = (tag: string): string | undefined => {
        const found = Array.from(node.children).find((c) => c.localName === tag);
        return found?.textContent?.trim() || undefined;
      };
      const getAllText = (tag: string): string[] =>
        Array.from(node.children)
          .filter((c) => c.localName === tag)
          .map((c) => c.textContent?.trim() || '')
          .filter(Boolean);

      return {
        'orcid-id': getText('orcid-id'),
        'given-names': getText('given-names'),
        'family-names': getText('family-names'),
        'credit-name': getText('credit-name') || null,
        'other-name': getAllText('other-name'),
        'institution-name': getAllText('institution-name'),
      };
    });
  } catch {
    return [];
  }
}

function escapeSolrPhrase(value: string): string {
  return value.replace(/["\\]/g, '').trim();
}
