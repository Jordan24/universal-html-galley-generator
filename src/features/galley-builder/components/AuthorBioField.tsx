import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { AuthorMetadata } from '../../../shared/types/galleyTypes';
import { extractBioPlainText } from '../../../shared/utils/authorBioUtils';
import styles from './AuthorOrcidCard.module.css';

interface AuthorBioFieldProps {
  author: AuthorMetadata;
  onUpdateBio: (authorId: string, bioText: string) => void;
}

export const AuthorBioField: React.FC<AuthorBioFieldProps> = ({
  author,
  onUpdateBio,
}) => {
  const canonicalPlainText = extractBioPlainText(author.bioHtml);
  const [draft, setDraft] = useState<string>(canonicalPlainText);

  useEffect(() => {
    setDraft((prev) => (prev.trim() === canonicalPlainText ? prev : canonicalPlainText));
  }, [author.id, canonicalPlainText]);

  const getBioStatusLabel = (): string | null => {
    if (!author.bioHtml) return null;
    if (author.bioSource === 'scraped') return 'From page';
    if (author.bioSource === 'manuscript') return 'From manuscript';
    return 'Manual';
  };

  const handleChange = (value: string) => {
    setDraft(value);
    onUpdateBio(author.id, value);
  };

  const handleClear = () => {
    setDraft('');
    onUpdateBio(author.id, '');
  };

  const statusLabel = getBioStatusLabel();

  return (
    <div className={styles.bioSection}>
      <div className={styles.bioHeaderRow}>
        <label htmlFor={`bio-input-${author.id}`} className={styles.bioLabel}>
          Bio popup
        </label>
        <div className={styles.bioHeaderActions}>
          {statusLabel && (
            <span className={`${styles.statusBadge} ${styles.statusFound}`}>
              {statusLabel}
            </span>
          )}
          {draft.trim() && (
            <button
              type="button"
              className={styles.bioClearBtn}
              onClick={handleClear}
              title={`Clear bio for ${author.name}`}
              aria-label={`Clear bio for ${author.name}`}
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      <textarea
        id={`bio-input-${author.id}`}
        className={styles.bioTextarea}
        rows={3}
        placeholder="Auto-detected from manuscript, or paste author bio to show the Bio link & popup..."
        value={draft}
        onChange={(e) => handleChange(e.target.value)}
        aria-label={`Author biography for ${author.name}`}
      />
    </div>
  );
};
