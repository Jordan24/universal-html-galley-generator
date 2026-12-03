import { normalizeAuthorName } from '../../../shared/utils/orcidUtils';

export interface ScoredCandidate {
  orcidUrl: string;
  nameScore: number;
  affiliationScore: number;
  worksCount: number;
}

const AFFILIATION_STOP_WORDS = new Set([
  'the', 'of', 'at', 'in', 'for', 'and', 'university', 'college', 'institute',
  'institution', 'department', 'school', 'center', 'centre', 'faculty', 'state',
]);

/**
 * Selects the highest-confidence ORCID candidate, requiring either an affiliation + name match
 * or a single unambiguous exact full-name match.
 */
export function selectBestCandidate(
  candidates: ScoredCandidate[],
  hasAffiliation: boolean
): string | null {
  if (candidates.length === 0) return null;

  const sorted = [...candidates].sort((a, b) => {
    const scoreDiff = (b.nameScore + b.affiliationScore) - (a.nameScore + a.affiliationScore);
    if (scoreDiff !== 0) return scoreDiff;
    return b.worksCount - a.worksCount;
  });

  const top = sorted[0];

  if (hasAffiliation && top.affiliationScore >= 20 && top.nameScore >= 35) {
    return top.orcidUrl;
  }

  const exactMatches = sorted.filter((c) => c.nameScore >= 50);
  if (exactMatches.length === 1) {
    return exactMatches[0].orcidUrl;
  }

  return null;
}

export function scoreNameMatch(targetName: string, candidateName: string): number {
  const normTarget = normalizeAuthorName(targetName);
  const normCandidate = normalizeAuthorName(candidateName);
  if (!normTarget || !normCandidate) return 0;

  if (normTarget === normCandidate) return 50;

  const targetTokens = normTarget.split(' ').filter(Boolean);
  const candidateTokens = normCandidate.split(' ').filter(Boolean);
  if (targetTokens.length < 2 || candidateTokens.length < 2) return 0;

  const candidateSet = new Set(candidateTokens);

  // Reversed order ("Last, First" vs "First Last") with identical tokens
  if (targetTokens.length === candidateTokens.length && targetTokens.every((t) => candidateSet.has(t))) {
    return 50;
  }

  const targetFirst = targetTokens[0];
  const targetLast = targetTokens[targetTokens.length - 1];
  const candFirst = candidateTokens[0];
  const candLast = candidateTokens[candidateTokens.length - 1];

  if (targetLast === candLast && targetFirst === candFirst) {
    return 40;
  }
  if (
    targetLast === candLast &&
    targetFirst[0] === candFirst[0] &&
    (targetFirst.length === 1 || candFirst.length === 1)
  ) {
    return 35;
  }

  return 0;
}

export function scoreAffiliationMatch(
  targetAffiliation: string | undefined,
  candidateInstitutions: string[]
): number {
  if (!targetAffiliation || candidateInstitutions.length === 0) return 0;
  const normTarget = normalizeAuthorName(targetAffiliation);
  if (!normTarget) return 0;

  const targetKeywords = normTarget
    .split(' ')
    .filter((token) => token.length > 2 && !AFFILIATION_STOP_WORDS.has(token));

  let bestScore = 0;
  for (const inst of candidateInstitutions) {
    const normInst = normalizeAuthorName(inst);
    if (!normInst) continue;

    if (normInst === normTarget || normInst.includes(normTarget) || normTarget.includes(normInst)) {
      bestScore = Math.max(bestScore, 40);
      continue;
    }

    if (targetKeywords.length > 0) {
      const instTokens = new Set(normInst.split(' '));
      const matchedCount = targetKeywords.filter((kw) => instTokens.has(kw)).length;
      if (matchedCount === targetKeywords.length) {
        bestScore = Math.max(bestScore, 35);
      } else if (matchedCount > 0) {
        bestScore = Math.max(bestScore, 20);
      }
    }
  }

  return bestScore;
}

export function splitAuthorName(name: string): { given: string; family: string } {
  const trimmed = name.trim();
  if (trimmed.includes(',')) {
    const [family, ...rest] = trimmed.split(',');
    return { given: rest.join(' ').trim(), family: family.trim() };
  }
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { given: '', family: parts[0] || '' };
  }
  return {
    given: parts.slice(0, -1).join(' '),
    family: parts[parts.length - 1],
  };
}
