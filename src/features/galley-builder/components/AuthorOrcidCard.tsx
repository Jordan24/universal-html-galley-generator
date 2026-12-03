import React, { useState, useEffect } from 'react';
import { ExternalLink, RefreshCw, Search, X } from 'lucide-react';
import { AuthorMetadata } from '../../../shared/types/galleyTypes';
import { OrcidLookupState } from '../hooks/useAuthorOrcids';
import { normalizeOrcidUrl } from '../../../shared/utils/orcidUtils';
import { AuthorBioField } from './AuthorBioField';
import styles from './AuthorOrcidCard.module.css';

interface AuthorOrcidCardProps {
  authors: AuthorMetadata[];
  lookupStatus: Record<string, OrcidLookupState>;
  onUpdateOrcid: (authorId: string, orcidInput: string) => void;
  onUpdateBio: (authorId: string, bioText: string) => void;
  onRetryLookup: (authorId: string) => void;
}

const OrcidBadgeIcon: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 256 256"
    aria-hidden="true"
    style={{ flexShrink: 0 }}
  >
    <path
      fill="#A6CE39"
      d="M256,128c0,70.7-57.3,128-128,128C57.3,256,0,198.7,0,128C0,57.3,57.3,0,128,0C198.7,0,256,57.3,256,128z"
    />
    <g fill="#FFFFFF">
      <path d="M86.3,186.2H70.9V79.1h15.4v48.4V186.2z" />
      <path d="M108.9,79.1h41.6c39.6,0,57,28.3,57,53.6c0,27.5-21.5,53.6-56.8,53.6h-41.8V79.1z M124.3,172.4h24.5c34.9,0,42.9-26.5,42.9-39.7c0-21.5-13.7-39.7-43.7-39.7h-23.7V172.4z" />
      <path d="M88.7,56.8c0,5.5-4.5,10.1-10.1,10.1c-5.6,0-10.1-4.6-10.1-10.1c0-5.6,4.5-10.1,10.1-10.1C84.2,46.7,88.7,51.3,88.7,56.8z" />
    </g>
  </svg>
);

export const AuthorOrcidCard: React.FC<AuthorOrcidCardProps> = ({
  authors,
  lookupStatus,
  onUpdateOrcid,
  onUpdateBio,
  onRetryLookup,
}) => {
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});

  useEffect(() => {
    setDraftValues((prev) => {
      const next: Record<string, string> = {};
      authors.forEach((author) => {
        const draftKey = `${author.id}::${author.name}`;
        const currentDraft = prev[draftKey];
        const normalizedDraft = currentDraft ? normalizeOrcidUrl(currentDraft) : null;
        if (author.orcid && normalizedDraft !== author.orcid) {
          next[draftKey] = author.orcid;
        } else if (currentDraft !== undefined) {
          next[draftKey] = currentDraft;
        } else {
          next[draftKey] = author.orcid || '';
        }
      });
      return next;
    });
  }, [authors]);

  if (authors.length === 0) {
    return null;
  }

  const handleInputChange = (authorId: string, draftKey: string, value: string) => {
    setDraftValues((prev) => ({ ...prev, [draftKey]: value }));
    const trimmed = value.trim();
    if (!trimmed) {
      onUpdateOrcid(authorId, '');
      return;
    }
    const normalized = normalizeOrcidUrl(trimmed);
    if (normalized) {
      onUpdateOrcid(authorId, normalized);
    }
  };

  const handleClear = (authorId: string, draftKey: string) => {
    setDraftValues((prev) => ({ ...prev, [draftKey]: '' }));
    onUpdateOrcid(authorId, '');
  };

  const getStatusLabel = (author: AuthorMetadata, status: OrcidLookupState): string | null => {
    if (status === 'loading') return 'Looking up...';
    if (author.orcid) {
      if (author.orcidSource === 'scraped') return 'From page';
      if (author.orcidSource === 'auto') return 'Auto-matched';
      return 'Manual';
    }
    if (status === 'not-found') return 'Not found';
    return null;
  };

  return (
    <div className={styles.cardContainer}>
      <div className={styles.headerRow}>
        <OrcidBadgeIcon size={20} />
        <span className={styles.title}>Author ORCID &amp; Bio</span>
      </div>

      <p className={styles.description}>
        Auto-matched ORCID iDs and manuscript biographies populate the author dropdown and Bio popup modal. Edit or clear either field anytime.
      </p>

      <div className={styles.authorList}>
        {authors.map((author) => {
          const draftKey = `${author.id}::${author.name}`;
          const status = lookupStatus[author.id] || 'idle';
          const draft = draftValues[draftKey] ?? author.orcid ?? '';
          const trimmedDraft = draft.trim();
          const validUrl = normalizeOrcidUrl(trimmedDraft);
          const isInvalid = Boolean(trimmedDraft) && !validUrl;
          const statusLabel = getStatusLabel(author, status);

          return (
            <div key={draftKey} className={styles.authorRow}>
              <div className={styles.authorMetaRow}>
                <div className={styles.authorIdentity}>
                  <span className={styles.authorName}>{author.name}</span>
                  {author.affiliation && (
                    <span className={styles.authorAffiliation}>{author.affiliation}</span>
                  )}
                </div>
                {statusLabel && (
                  <span
                    className={`${styles.statusBadge} ${
                      author.orcid
                        ? styles.statusFound
                        : status === 'loading'
                        ? styles.statusLoading
                        : styles.statusMuted
                    }`}
                  >
                    {statusLabel}
                  </span>
                )}
              </div>

              <div className={styles.inputRow}>
                <input
                  id={`orcid-input-${author.id}`}
                  type="text"
                  className={`${styles.inputField} ${isInvalid ? styles.inputInvalid : ''}`}
                  placeholder="0000-0002-8891-7440 or https://orcid.org/..."
                  value={draft}
                  onChange={(e) => handleInputChange(author.id, draftKey, e.target.value)}
                  aria-label={`ORCID iD for ${author.name}`}
                  aria-invalid={isInvalid}
                />

                <button
                  type="button"
                  className={styles.iconBtn}
                  onClick={() => onRetryLookup(author.id)}
                  disabled={status === 'loading'}
                  title={`Look up ORCID for ${author.name}`}
                  aria-label={`Look up ORCID for ${author.name}`}
                >
                  {status === 'loading' ? (
                    <RefreshCw size={15} className="animate-spin" />
                  ) : (
                    <Search size={15} />
                  )}
                </button>

                {validUrl && (
                  <a
                    href={validUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.iconBtn}
                    title={`Verify ${validUrl}`}
                    aria-label={`Open ORCID profile for ${author.name} in new tab`}
                  >
                    <ExternalLink size={15} />
                  </a>
                )}

                {trimmedDraft && (
                  <button
                    type="button"
                    className={styles.iconBtn}
                    onClick={() => handleClear(author.id, draftKey)}
                    title={`Remove ORCID for ${author.name}`}
                    aria-label={`Remove ORCID for ${author.name}`}
                  >
                    <X size={15} />
                  </button>
                )}
              </div>

              {isInvalid && (
                <div className={styles.validationHint} role="alert">
                  Enter a valid 16-digit ORCID iD (e.g. 0000-0002-8891-7440)
                </div>
              )}

              <AuthorBioField author={author} onUpdateBio={onUpdateBio} />
            </div>
          );
        })}
      </div>
    </div>
  );
};
