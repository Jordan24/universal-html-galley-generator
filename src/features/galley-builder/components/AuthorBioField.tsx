import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Bold, Italic, Underline, X } from 'lucide-react';
import { AuthorMetadata } from '../../../shared/types/galleyTypes';
import {
  hydrateSafeBioEditor,
  normalizeBioRichHtml,
  serializeBioContainer,
} from '../../../shared/utils/authorBioRichText';
import {
  BioFormatCommand,
  BioFormatState,
  EMPTY_BIO_FORMAT_STATE,
  applyBioInlineFormat,
  captureEditorSelection,
  insertSanitizedBioPaste,
  queryBioFormatState,
} from '../services/bioEditorCommands';
import cardStyles from './AuthorOrcidCard.module.css';
import styles from './AuthorBioField.module.css';

interface AuthorBioFieldProps {
  author: AuthorMetadata;
  onUpdateBio: (authorId: string, bioHtml: string) => void;
}

const BIO_PLACEHOLDER =
  'Auto-detected from manuscript, or paste author bio to show the Bio link & popup...';

export const AuthorBioField: React.FC<AuthorBioFieldProps> = ({
  author,
  onUpdateBio,
}) => {
  const canonicalHtml = normalizeBioRichHtml(author.bioHtml ?? '');
  const editorRef = useRef<HTMLDivElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const lastEmittedHtmlRef = useRef<string | null>(null);

  const [hasContent, setHasContent] = useState<boolean>(Boolean(canonicalHtml));
  const [formatState, setFormatState] = useState<BioFormatState>(EMPTY_BIO_FORMAT_STATE);

  const labelId = `bio-label-${author.id}`;
  const editorId = `bio-input-${author.id}`;

  // Hydrate editor DOM when mounting, switching authors, or receiving external bio updates
  useEffect(() => {
    const editorEl = editorRef.current;
    if (!editorEl) return;

    if (lastEmittedHtmlRef.current !== null && canonicalHtml === lastEmittedHtmlRef.current) {
      return;
    }

    hydrateSafeBioEditor(editorEl, author.bioHtml);
    lastEmittedHtmlRef.current = canonicalHtml;
    setHasContent(Boolean(canonicalHtml));
  }, [author.id, author.bioHtml, canonicalHtml]);

  const refreshFormatState = useCallback(() => {
    const editorEl = editorRef.current;
    if (!editorEl) return;

    const activeRange = captureEditorSelection(editorEl);
    if (activeRange) {
      savedRangeRef.current = activeRange;
    }

    const next = queryBioFormatState(editorEl);
    setFormatState((prev) =>
      prev.isBold === next.isBold &&
      prev.isItalic === next.isItalic &&
      prev.isUnderline === next.isUnderline
        ? prev
        : next
    );
  }, []);

  useEffect(() => {
    const handleSelectionChange = () => {
      refreshFormatState();
    };

    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [refreshFormatState]);

  const emitEditorChange = useCallback(() => {
    const editorEl = editorRef.current;
    if (!editorEl) return;

    const normalizedHtml = serializeBioContainer(editorEl);
    setHasContent(Boolean(normalizedHtml));

    if (normalizedHtml !== lastEmittedHtmlRef.current) {
      lastEmittedHtmlRef.current = normalizedHtml;
      onUpdateBio(author.id, normalizedHtml);
    }
  }, [author.id, onUpdateBio]);

  const handleFormat = (command: BioFormatCommand) => {
    const editorEl = editorRef.current;
    if (!editorEl) return;

    applyBioInlineFormat(editorEl, command, savedRangeRef.current);
    emitEditorChange();
    refreshFormatState();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey) return;

    const key = e.key.toLowerCase();
    if (key === 'b') {
      e.preventDefault();
      handleFormat('bold');
    } else if (key === 'i') {
      e.preventDefault();
      handleFormat('italic');
    } else if (key === 'u') {
      e.preventDefault();
      handleFormat('underline');
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const editorEl = editorRef.current;
    if (!editorEl || !e.clipboardData) return;

    e.preventDefault();
    insertSanitizedBioPaste(editorEl, e.clipboardData);
    emitEditorChange();
    refreshFormatState();
  };

  const handleBlur = () => {
    const editorEl = editorRef.current;
    if (editorEl && !serializeBioContainer(editorEl)) {
      editorEl.replaceChildren();
    }
    setFormatState(EMPTY_BIO_FORMAT_STATE);
  };

  const handleClear = () => {
    const editorEl = editorRef.current;
    if (editorEl) {
      editorEl.replaceChildren();
    }
    savedRangeRef.current = null;
    lastEmittedHtmlRef.current = '';
    setHasContent(false);
    setFormatState(EMPTY_BIO_FORMAT_STATE);
    onUpdateBio(author.id, '');
  };

  const getBioStatusLabel = (): string | null => {
    if (!author.bioHtml) return null;
    if (author.bioSource === 'scraped') return 'From page';
    if (author.bioSource === 'manuscript') return 'From manuscript';
    return 'Manual';
  };

  const statusLabel = getBioStatusLabel();

  return (
    <div className={styles.bioSection}>
      <div className={styles.bioHeaderRow}>
        <span
          id={labelId}
          className={styles.bioLabel}
          onClick={() => editorRef.current?.focus()}
        >
          Bio popup
        </span>
        <div className={styles.bioHeaderActions}>
          {statusLabel && (
            <span className={`${cardStyles.statusBadge} ${cardStyles.statusFound}`}>
              {statusLabel}
            </span>
          )}
          {hasContent && (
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

      <div className={styles.bioEditorShell}>
        <div
          className={styles.bioToolbar}
          role="toolbar"
          aria-label={`Formatting controls for ${author.name} bio`}
        >
          <button
            type="button"
            className={`${styles.formatBtn} ${formatState.isBold ? styles.formatBtnActive : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleFormat('bold')}
            aria-label="Bold"
            aria-pressed={formatState.isBold}
            title="Bold (Ctrl/⌘+B)"
          >
            <Bold size={13} aria-hidden="true" />
          </button>

          <button
            type="button"
            className={`${styles.formatBtn} ${formatState.isItalic ? styles.formatBtnActive : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleFormat('italic')}
            aria-label="Italic"
            aria-pressed={formatState.isItalic}
            title="Italic (Ctrl/⌘+I)"
          >
            <Italic size={13} aria-hidden="true" />
          </button>

          <button
            type="button"
            className={`${styles.formatBtn} ${formatState.isUnderline ? styles.formatBtnActive : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleFormat('underline')}
            aria-label="Underline"
            aria-pressed={formatState.isUnderline}
            title="Underline (Ctrl/⌘+U)"
          >
            <Underline size={13} aria-hidden="true" />
          </button>
        </div>

        <div
          ref={editorRef}
          id={editorId}
          className={styles.bioEditor}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label={`Author biography for ${author.name}`}
          data-placeholder={BIO_PLACEHOLDER}
          data-empty={hasContent ? 'false' : 'true'}
          onInput={emitEditorChange}
          onKeyDown={handleKeyDown}
          onKeyUp={refreshFormatState}
          onMouseUp={refreshFormatState}
          onFocus={refreshFormatState}
          onBlur={handleBlur}
          onPaste={handlePaste}
        />
      </div>
    </div>
  );
};
