import React, { useState, useEffect } from 'react';
import { Header } from './shared/components/Header';
import { ParsedPaper, ScrapedTemplate, ThemeMode, GalleyDisplayOptions } from './shared/types/galleyTypes';
import { FileDropzone } from './features/pdf-ingestion/components/FileDropzone';
import { UrlScraperForm } from './features/journal-scraper/components/UrlScraperForm';
import { assembleGalleyHtml } from './features/galley-builder/services/galleyAssembler';
import { GalleyOptionsControls } from './features/galley-builder/components/GalleyOptionsControls';
import { AuthorOrcidCard } from './features/galley-builder/components/AuthorOrcidCard';
import { useAuthorOrcids } from './features/galley-builder/hooks/useAuthorOrcids';
import { loadSavedGalleyOptions, saveGalleyOptions } from './features/galley-builder/services/galleyOptionsStorage';
import { PreviewSandbox } from './features/preview-sandbox/components/PreviewSandbox';
import { Eye, ArrowRight } from 'lucide-react';
import { MobileTabBar, MobileTab } from './shared/components/MobileTabBar';
import { VersionBadge } from './shared/components/VersionBadge';
import { SAMPLE_MOCK_PAPER } from './shared/utils/sampleMockPaper';
import styles from './App.module.css';

interface AppProps {
  initialMobileTab?: MobileTab;
}

export const App: React.FC<AppProps> = ({ initialMobileTab = 'controls' }) => {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined') {
      const savedTheme = localStorage.getItem('theme');
      if (savedTheme === 'dark' || savedTheme === 'light') {
        return savedTheme;
      }
      const systemPrefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      return systemPrefersDark ? 'dark' : 'light';
    }
    return 'light';
  });
  const [parsedPaper, setParsedPaper] = useState<ParsedPaper | null>(() => {
    if (typeof window !== 'undefined' && window.location?.search) {
      const params = new URLSearchParams(window.location.search);
      if (params.get('sample') === 'true') {
        return SAMPLE_MOCK_PAPER;
      }
    }
    return null;
  });
  const [scrapedTemplate, setScrapedTemplate] = useState<ScrapedTemplate | null>(null);
  const [assembledHtml, setAssembledHtml] = useState<string | null>(null);
  const [isFileLoading, setIsFileLoading] = useState(false);
  const [isScraperLoading, setIsScraperLoading] = useState(false);
  const [hasEdits, setHasEdits] = useState(false);
  const [isLeftPanelCollapsed, setIsLeftPanelCollapsed] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('galley_left_panel_collapsed') === 'true';
    }
    return false;
  });
  const [galleyOptions, setGalleyOptions] = useState<GalleyDisplayOptions>(() => loadSavedGalleyOptions());
  const { authors, lookupStatus, updateAuthorOrcid, updateAuthorBio, retryAuthorLookup } = useAuthorOrcids(parsedPaper, scrapedTemplate);
  const [mobileTab, setMobileTab] = useState<MobileTab>(initialMobileTab);
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(max-width: 1080px)').matches;
    }
    return false;
  });

  const handleGalleyOptionsChange = (newOptions: GalleyDisplayOptions) => {
    setGalleyOptions(newOptions);
    saveGalleyOptions(newOptions);
  };

  const hasScrapedTemplate = Boolean(scrapedTemplate && !scrapedTemplate.isScrapeFallback);

  const handleTemplateScraped = (template: ScrapedTemplate | null) => {
    setScrapedTemplate(template);
    if (template && !template.isScrapeFallback) {
      setGalleyOptions((prev) => {
        if (prev.fontFamily === 'inherit') {
          return prev;
        }
        const next: GalleyDisplayOptions = { ...prev, fontFamily: 'inherit' };
        saveGalleyOptions(next);
        return next;
      });
    }
  };

  const handleToggleLeftPanel = () => {
    setIsLeftPanelCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('galley_left_panel_collapsed', String(next));
      return next;
    });
  };

  // Keyboard shortcut listener (Cmd+[ or Ctrl+[) to toggle left toolbar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === '[') {
        e.preventDefault();
        handleToggleLeftPanel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Keep DOM attribute in sync with theme state
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Listen to system color scheme changes if the user hasn't explicitly set a preference
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleSystemThemeChange = (e: MediaQueryListEvent) => {
      const savedTheme = localStorage.getItem('theme');
      if (!savedTheme) {
        setTheme(e.matches ? 'dark' : 'light');
      }
    };

    mediaQuery.addEventListener('change', handleSystemThemeChange);
    return () => {
      mediaQuery.removeEventListener('change', handleSystemThemeChange);
    };
  }, []);

  // Listen to viewport width changes across responsive breakpoint (1080px)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) {
      return;
    }
    const mediaQuery = window.matchMedia('(max-width: 1080px)');
    const handleViewportChange = (e: MediaQueryListEvent | MediaQueryList) => {
      setIsMobile(e.matches);
    };

    setIsMobile(mediaQuery.matches);

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleViewportChange);
    } else if (mediaQuery.addListener) {
      mediaQuery.addListener(handleViewportChange);
    }

    return () => {
      if (mediaQuery.removeEventListener) {
        mediaQuery.removeEventListener('change', handleViewportChange);
      } else if (mediaQuery.removeListener) {
        mediaQuery.removeListener(handleViewportChange);
      }
    };
  }, []);

  // Toggle Theme and save preference
  const handleToggleTheme = () => {
    const nextTheme: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    localStorage.setItem('theme', nextTheme);
  };

  // Re-assemble Galley HTML whenever paper, template, options, or author ORCIDs update
  useEffect(() => {
    if (parsedPaper) {
      const html = assembleGalleyHtml(parsedPaper, scrapedTemplate, galleyOptions, authors);
      setAssembledHtml(html);
      setHasEdits(false); // Reset edits when base parameters change
    } else {
      setAssembledHtml(null);
      setHasEdits(false);
    }
  }, [parsedPaper, scrapedTemplate, galleyOptions, authors]);

  // Determine accessibility aria-hidden states based on mobile tab active status vs desktop collapse state
  const isControlsHidden = isMobile ? mobileTab === 'preview' : isLeftPanelCollapsed;
  const isPreviewHidden = isMobile ? mobileTab === 'controls' : false;

  return (
    <>
      <Header theme={theme} onToggleTheme={handleToggleTheme} />

      <MobileTabBar
        activeTab={mobileTab}
        onTabChange={setMobileTab}
        hasPaper={Boolean(parsedPaper)}
        hasEdits={hasEdits}
      />

      <main
        data-mobile-tab={mobileTab}
        className={`${styles.mainLayout} ${isLeftPanelCollapsed ? styles.mainLayoutCollapsed : ''} ${
          mobileTab === 'preview' ? styles.mainLayoutMobilePreview : styles.mainLayoutMobileControls
        }`}
      >
        {/* Left Column: Input Wizard Controls */}
        <section
          id="panel-controls"
          role={isMobile ? 'tabpanel' : 'region'}
          aria-labelledby={isMobile ? 'tab-controls' : undefined}
          aria-label={isMobile ? undefined : 'Galley Generation Wizard Controls'}
          className={`${styles.leftControlColumn} ${
            isLeftPanelCollapsed ? styles.leftControlColumnCollapsed : ''
          } ${mobileTab === 'preview' ? styles.leftControlColumnMobileHidden : ''}`}
          aria-hidden={isControlsHidden}
        >
          <FileDropzone
            parsedPaper={parsedPaper}
            onPaperParsed={setParsedPaper}
            isLoading={isFileLoading}
            setIsLoading={setIsFileLoading}
          />

          <UrlScraperForm
            scrapedTemplate={scrapedTemplate}
            onTemplateScraped={handleTemplateScraped}
            isLoading={isScraperLoading}
            setIsLoading={setIsScraperLoading}
            hasEdits={hasEdits}
          />

          <AuthorOrcidCard
            authors={authors}
            lookupStatus={lookupStatus}
            onUpdateOrcid={updateAuthorOrcid}
            onUpdateBio={updateAuthorBio}
            onRetryLookup={retryAuthorLookup}
          />

          <GalleyOptionsControls
            options={galleyOptions}
            onOptionsChange={handleGalleyOptionsChange}
            hasScrapedTemplate={hasScrapedTemplate}
          />
        </section>

        {/* Right Column: Live Isolated Preview Sandbox */}
        <section
          id="panel-preview"
          role={isMobile ? 'tabpanel' : 'region'}
          aria-labelledby={isMobile ? 'tab-preview' : undefined}
          aria-label={isMobile ? undefined : 'Live Galley Preview Sandbox'}
          className={`${styles.rightPreviewColumn} ${
            mobileTab === 'controls' ? styles.rightPreviewColumnMobileHidden : ''
          }`}
          aria-hidden={isPreviewHidden}
        >
          <PreviewSandbox
            assembledHtml={assembledHtml}
            paperTitle={parsedPaper?.title}
            hasPaper={Boolean(parsedPaper)}
            hasTemplate={Boolean(scrapedTemplate)}
            onHtmlChange={(updatedHtml) => {
              setAssembledHtml(updatedHtml);
              setHasEdits(true);
            }}
            onRefresh={() => {
              if (parsedPaper) {
                setAssembledHtml(assembleGalleyHtml(parsedPaper, scrapedTemplate, galleyOptions, authors));
                setHasEdits(false);
              }
            }}
            isLeftPanelCollapsed={isLeftPanelCollapsed}
            onToggleLeftPanel={handleToggleLeftPanel}
          />
        </section>
      </main>

      {/* Mobile Floating Preview Jump Bar */}
      {parsedPaper && mobileTab === 'controls' && (
        <div className={styles.floatingPreviewBar}>
          <button
            type="button"
            className={styles.floatingPreviewBtn}
            onClick={() => setMobileTab('preview')}
            aria-label="View Live Galley Preview"
          >
            <Eye size={17} />
            <span>View Preview ({parsedPaper.pageCount} {parsedPaper.pageCount === 1 ? 'Page' : 'Pages'})</span>
            <ArrowRight size={15} />
          </button>
        </div>
      )}

      <VersionBadge />
    </>
  );
};

export default App;
