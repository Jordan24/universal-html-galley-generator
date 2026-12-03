import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Eye, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { EditorToolbar } from './EditorToolbar';
import {
  captureSelectionRange,
  DEFAULT_TOOLBAR_STATE,
  getToolbarState,
  resolveRestorableRange,
  restoreIframeFocusAndSelection,
  scheduleScrollRestore,
  setupIframeEditing,
  ToolbarState,
} from '../services/editorCommands';
import { ExportControls } from '../../export-bundle/components/ExportControls';
import { ViewportModeControls, ViewportMode, getViewportWidth } from './ViewportModeControls';
import styles from './PreviewSandbox.module.css';

interface PreviewSandboxProps {
  assembledHtml: string | null;
  paperTitle?: string;
  hasPaper?: boolean;
  hasTemplate?: boolean;
  onRefresh?: () => void;
  onHtmlChange?: (updatedHtml: string) => void;
  isLeftPanelCollapsed?: boolean;
  onToggleLeftPanel?: () => void;
}


export const PreviewSandbox: React.FC<PreviewSandboxProps> = ({
  assembledHtml,
  paperTitle,
  hasPaper = false,
  hasTemplate = false,
  onRefresh,
  onHtmlChange,
  isLeftPanelCollapsed = false,
  onToggleLeftPanel,
}) => {
  const [viewport, setViewport] = useState<ViewportMode>('desktop');
  const [refreshKey, setRefreshKey] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [iframeDoc, setIframeDoc] = useState<Document | null>(null);

  // Maintain local srcDoc state to prevent iframe reload on internal typing
  const [iframeSrcDoc, setIframeSrcDoc] = useState<string | null>(assembledHtml);
  const currentHtmlRef = useRef<string | null>(assembledHtml);

  const [toolbarState, setToolbarState] = useState<ToolbarState>(DEFAULT_TOOLBAR_STATE);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const scrollPosRef = useRef<{ top: number; left: number }>({ top: 0, left: 0 });
  const prevPaperTitleRef = useRef<string | undefined>(paperTitle);
  const savedRangeRef = useRef<Range | null>(null);
  const isRestoringSelectionRef = useRef(false);

  useEffect(() => {
    if (!isSpinning) return;
    const timer = setTimeout(() => setIsSpinning(false), 600);
    return () => clearTimeout(timer);
  }, [isSpinning]);

  // Reset scroll position if paper changes
  useEffect(() => {
    if (paperTitle !== prevPaperTitleRef.current) {
      prevPaperTitleRef.current = paperTitle;
      scrollPosRef.current = { top: 0, left: 0 };
    }
  }, [paperTitle]);

  // Sync external assembledHtml changes (PDF/DOCX load or replace, scraper fetch, option changes)
  useEffect(() => {
    if (assembledHtml !== currentHtmlRef.current) {
      currentHtmlRef.current = assembledHtml;
      savedRangeRef.current = null;
      setIframeSrcDoc(assembledHtml);
      setRefreshKey((prev) => prev + 1);
      scrollPosRef.current = { top: 0, left: 0 };
    }
  }, [assembledHtml]);

  // Handle internal typing and DOM editing inside iframe
  const handleDomEvent = useCallback(() => {
    const iframe = iframeRef.current;
    if (!iframe || !iframe.contentDocument) return;

    const doc = iframe.contentDocument;
    const newHtml = '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;

    // Save internal edit so useEffect ignores this change for srcDoc updating
    currentHtmlRef.current = newHtml;

    if (onHtmlChange) {
      onHtmlChange(newHtml);
    }

    setToolbarState(getToolbarState(doc));
  }, [onHtmlChange]);

  const handlePrepareToolbarAction = useCallback(() => {
    const doc = iframeRef.current?.contentDocument;
    if (!doc || isRestoringSelectionRef.current) return;
    const liveRange = captureSelectionRange(doc);
    if (liveRange && (!liveRange.collapsed || !savedRangeRef.current)) {
      savedRangeRef.current = liveRange;
    }
  }, []);

  const handleExecuteEditorAction = useCallback(
    (action: (doc: Document, savedRange: Range | null) => void) => {
      const doc = iframeRef.current?.contentDocument;
      if (!doc) return;

      isRestoringSelectionRef.current = true;
      try {
        const rangeToRestore = resolveRestorableRange(doc, savedRangeRef.current);
        restoreIframeFocusAndSelection(doc, rangeToRestore);
        action(doc, rangeToRestore);

        const updatedRange = captureSelectionRange(doc);
        if (updatedRange) {
          savedRangeRef.current = updatedRange;
        }
      } finally {
        isRestoringSelectionRef.current = false;
      }

      handleDomEvent();
    },
    [handleDomEvent]
  );

  const handleIframeLoad = useCallback(() => {
    const iframe = iframeRef.current;
    if (!iframe || !iframe.contentDocument) return;

    const doc = iframe.contentDocument;
    const win = iframe.contentWindow;
    savedRangeRef.current = null;
    setIframeDoc(doc);

    setupIframeEditing(doc);
    scheduleScrollRestore(win, () => scrollPosRef.current);

    const handleScroll = () => {
      if (win && doc) {
        scrollPosRef.current = {
          top: win.scrollY || doc.documentElement.scrollTop || doc.body.scrollTop || 0,
          left: win.scrollX || doc.documentElement.scrollLeft || doc.body.scrollLeft || 0,
        };
      }
    };

    const saveSelectionIfFocused = () => {
      if (isRestoringSelectionRef.current || !doc.hasFocus()) return;
      const range = captureSelectionRange(doc);
      if (range) savedRangeRef.current = range;
    };

    const handleInput = () => {
      saveSelectionIfFocused();
      handleDomEvent();
    };

    const handleSelection = () => {
      saveSelectionIfFocused();
      if (!isRestoringSelectionRef.current && doc.hasFocus()) {
        setToolbarState(getToolbarState(doc));
      }
    };

    const handleBlur = () => {
      if (!isRestoringSelectionRef.current) handleDomEvent();
    };

    doc.addEventListener('input', handleInput);
    doc.addEventListener('keyup', handleInput);
    doc.addEventListener('mouseup', handleSelection);
    doc.addEventListener('selectionchange', handleSelection);
    doc.addEventListener('blur', handleBlur, true);
    doc.addEventListener('scroll', handleScroll, { passive: true });
    win?.addEventListener('scroll', handleScroll, { passive: true });
  }, [handleDomEvent]);

  // Ensure iframe editing remains active when iframe document is ready
  useEffect(() => {
    if (iframeDoc) {
      setupIframeEditing(iframeDoc);
    }
  }, [iframeDoc]);

  const handleRefresh = () => {
    scrollPosRef.current = { top: 0, left: 0 };
    setRefreshKey((prev) => prev + 1);
    setIsSpinning(true);
    onRefresh?.();
  };

  const getPlaceholderText = (): string => {
    if (!hasPaper && !hasTemplate) return 'Upload a PDF Galley paper and enter a Target Article URL to generate a live preview.';
    if (hasPaper && !hasTemplate) return 'Target Article URL is required to render the live preview. Please enter a URL and click Fetch.';
    if (!hasPaper && hasTemplate) return 'PDF Galley paper is required to render the live preview. Please upload a PDF file.';
    return 'Upload a PDF Galley paper and fetch a target journal URL to generate a live preview.';
  };

  return (
    <div className={styles.sandboxContainer}>
      {/* Upper Control Bar */}
      <div className={styles.toolbar}>
        <div className={styles.titleGroup}>
          {onToggleLeftPanel && (
            <button
              type="button"
              className={`${styles.toggleSidebarBtn} ${isLeftPanelCollapsed ? styles.toggleSidebarBtnHighlight : ''}`}
              onClick={onToggleLeftPanel}
              aria-label={isLeftPanelCollapsed ? 'Expand left toolbar section' : 'Collapse left toolbar section'}
              title={isLeftPanelCollapsed ? 'Expand left toolbar section (⌘[ / Ctrl+[)' : 'Collapse left toolbar section (⌘[ / Ctrl+[)'}
            >
              {isLeftPanelCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
              {isLeftPanelCollapsed && <span className={styles.toggleBtnLabel}>Show Controls</span>}
            </button>
          )}
          <Eye size={18} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
          <span className={styles.titleTextFull}>Live Isolated Preview Sandbox</span>
          <span className={styles.titleTextShort}>Preview</span>
        </div>

        <div className={styles.rightControls}>
          <ViewportModeControls
            viewport={viewport}
            onViewportChange={setViewport}
            onRefresh={handleRefresh}
            isSpinning={isSpinning}
          />

          <ExportControls
            assembledHtml={assembledHtml}
            paperTitle={paperTitle}
          />
        </div>
      </div>

      {/* Rich Text Formatting Toolbar */}
      {assembledHtml && (
        <EditorToolbar
          iframeDoc={iframeDoc}
          toolbarState={toolbarState}
          onPrepareAction={handlePrepareToolbarAction}
          onExecuteAction={handleExecuteEditorAction}
          onResetOriginal={onRefresh}
        />
      )}

      {/* Live Preview Viewport */}
      <div className={styles.frameViewportWrapper}>
        {assembledHtml ? (
          <iframe
            ref={iframeRef}
            key={`${viewport}-${refreshKey}`}
            className={styles.iframe}
            style={{ width: getViewportWidth(viewport), maxWidth: '100%' }}
            srcDoc={iframeSrcDoc ?? undefined}
            onLoad={handleIframeLoad}
            title="Live Galley Isolated Preview Sandbox"
            sandbox="allow-same-origin allow-scripts allow-popups allow-popups-to-escape-sandbox"
          />
        ) : (
          <div className={styles.placeholderBox}>
            <Eye size={48} style={{ opacity: 0.3 }} />
            <div>
              <div style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                No Galley Rendered Yet
              </div>
              <div style={{ fontSize: '0.8125rem', marginTop: '0.25rem' }}>
                {getPlaceholderText()}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
