import React, { useState, useRef } from 'react';
import { Upload, FileCheck, FileText, RefreshCw } from 'lucide-react';
import { ParsedPaper } from '../../../shared/types/galleyTypes';
import { parsePdfGalleyFile } from '../services/pdfParser';
import { parseDocxGalleyFile } from '../../docx-ingestion/services/docxParser';
import styles from './FileDropzone.module.css';

interface FileDropzoneProps {
  parsedPaper: ParsedPaper | null;
  onPaperParsed: (paper: ParsedPaper | null) => void;
  isLoading: boolean;
  setIsLoading: (loading: boolean) => void;
}

export const FileDropzone: React.FC<FileDropzoneProps> = ({
  parsedPaper,
  onPaperParsed,
  isLoading,
  setIsLoading,
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const [loadingText, setLoadingText] = useState('Parsing Document Structure...');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
    const isDocx =
      file.name.toLowerCase().endsWith('.docx') ||
      file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

    if (!isPdf && !isDocx) {
      alert('Please select a valid PDF (.pdf) or Word (.docx) paper Galley file.');
      return;
    }

    setIsLoading(true);
    setLoadingText(isDocx ? 'Parsing DOCX Document & Footnotes...' : 'Parsing PDF Galley Structure...');

    try {
      let parsed: ParsedPaper;
      if (isDocx) {
        parsed = await parseDocxGalleyFile(file);
      } else {
        parsed = await parsePdfGalleyFile(file);
      }
      onPaperParsed(parsed);
    } catch (err) {
      console.error('Failed to parse manuscript file:', err);
      const fileTypeLabel = isDocx ? 'DOCX' : 'PDF';
      alert(`Could not parse the ${fileTypeLabel} file. Please ensure it is a valid, uncorrupted document.`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const openFilePicker = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
    e.target.value = '';
  };

  if (parsedPaper) {
    const formattedSize = (parsedPaper.fileSizeBytes / (1024 * 1024)).toFixed(2) + ' MB';
    const isDocxFile = parsedPaper.fileName.toLowerCase().endsWith('.docx');
    const formatBadge = isDocxFile ? 'DOCX' : 'PDF';

    return (
      <div
        className={`${styles.dropzoneContainer} ${styles.fileUploadedContainer} ${isDragOver ? styles.dropzoneActive : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className={styles.fileInput}
          onChange={handleInputChange}
        />
        <div className={styles.dropzoneContent}>
          <div className={styles.successIconWrapper}>
            <FileCheck size={24} />
          </div>
          <div className={styles.fileInfoGroup}>
            <div className={styles.fileName} title={parsedPaper.fileName}>
              <span
                style={{
                  display: 'inline-block',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  backgroundColor: isDocxFile ? '#2563eb' : '#dc2626',
                  color: '#ffffff',
                  padding: '1px 5px',
                  borderRadius: '3px',
                  marginRight: '6px',
                  verticalAlign: 'middle',
                }}
              >
                {formatBadge}
              </span>
              {parsedPaper.fileName}
            </div>
            <div className={styles.fileMeta}>
              <span>{formattedSize}</span>
              <span className={styles.metaDot}>•</span>
              <span>{parsedPaper.pageCount} Page(s)</span>
              <span className={styles.metaDot}>•</span>
              <span>{parsedPaper.footnotes.length} Footnote(s)</span>
            </div>
          </div>
          <div className={styles.actionButtons}>
            <button
              type="button"
              className={styles.replaceButton}
              onClick={openFilePicker}
              title="Select a different PDF or DOCX file"
            >
              <RefreshCw size={13} />
              <span>Replace Document</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${styles.dropzoneContainer} ${isDragOver ? styles.dropzoneActive : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={openFilePicker}
      role="button"
      tabIndex={0}
      aria-label="Upload academic PDF or DOCX Galley file"
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          openFilePicker();
        }
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className={styles.fileInput}
        onChange={handleInputChange}
      />
      <div className={styles.dropzoneContent}>
        <div className={styles.iconWrapper}>
          {isLoading ? <FileText size={24} className="animate-spin" /> : <Upload size={24} />}
        </div>
        <div className={styles.title}>
          {isLoading ? loadingText : 'Upload or Drag & Drop PDF / DOCX Galley'}
        </div>
        <div className={styles.subtitle}>
          Extracts structured text, headings, formatting, superscripts, and footnotes client-side
        </div>
      </div>
    </div>
  );
};
