import { createServer } from 'vite';
import assert from 'node:assert/strict';

async function runTests() {
  console.log('--- Starting Universal HTML Galley Generator Tests ---');
  const server = await createServer({ appType: 'custom', server: { middlewareMode: true } });
  
  try {
    const { assembleGalleyHtml } = await server.ssrLoadModule('./src/features/galley-builder/services/galleyAssembler.ts');
    
    const mockPaper = {
      fileName: 'responsive-test.pdf',
      fileSizeBytes: 1024 * 1024 * 2,
      pageCount: 8,
      title: 'Mobile-Optimized Academic Galley Publishing',
      authors: ['Alice Researcher', 'Bob Academic'],
      abstract: 'A comprehensive study on mobile responsiveness and readability in digital journals.',
      sections: [
        {
          heading: 'Introduction',
          paragraphs: [
            'Digital publishing must adapt seamlessly across desktop and mobile devices.',
            { text: 'A notable blockquote reflecting on mobile readability.', isBlockQuote: true },
          ],
        },
        {
          heading: 'Evaluation',
          paragraphs: [
            'As depicted in Figure 1, the responsive layout scales smoothly.',
          ],
        },
      ],
      figures: [
        {
          id: 'fig-1',
          caption: 'Figure 1: Responsive galley rendering on mobile viewports.',
          dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
          altText: 'Responsive diagram',
        },
      ],
      footnotes: [
        {
          id: 'fn-1',
          label: '1',
          text: 'Refer to mobile accessibility guidelines.',
          refAnchorId: 'fnref-1',
          noteAnchorId: 'fn-1',
        },
      ],
    };

    // Test 1: Mobile viewport and media query verification
    console.log('✓ Test 1: Verifying mobile viewport and responsive CSS rules...');
    const html1 = assembleGalleyHtml(mockPaper, null);
    assert.ok(html1.includes('<meta name="viewport" content="width=device-width, initial-scale=1.0">'), 'Missing viewport meta tag');
    assert.ok(html1.includes('@media (max-width: 640px)'), 'Missing mobile max-width: 640px media query');
    assert.ok(html1.includes('.galley-container { padding: 1.5rem 1rem !important; }'), 'Missing mobile container padding rule');
    assert.ok(html1.includes('.galley-article-title { font-size: 1.5rem !important; }'), 'Missing mobile title font-size rule');
    assert.ok(html1.includes('.galley-blockquote { margin: 1.25rem 0.75rem !important; }'), 'Missing mobile blockquote margin rule');
    assert.ok(html1.includes('.galley-figure-img { max-width: 100% !important; min-width: 0 !important;'), 'Missing mobile figure width rule');
    console.log('  -> Passed: Mobile viewport and media query verified.');

    // Test 2: Custom options (narrow container, left alignment, loose line height)
    console.log('✓ Test 2: Verifying custom galley display options...');
    const customOptions = {
      showTitleInBody: true,
      showAuthorsInBody: true,
      showAbstractInBody: true,
      textAlign: 'left',
      fontFamily: 'sans-serif',
      lineHeight: 'loose',
      headingNumbering: 'decimal',
      headingTransform: 'uppercase',
      abstractStyle: 'card',
      abstractCardColor: '#10b981',
      footnoteStyle: 'bottom-endnotes',
      containerWidth: 'narrow',
    };
    const html2 = assembleGalleyHtml(mockPaper, null, customOptions);
    assert.ok(html2.includes('max-width: 700px;'), 'Narrow container width not applied');
    assert.ok(html2.includes('text-align: left;'), 'Left text alignment not applied');
    assert.ok(html2.includes('line-height: 2.0;'), 'Loose line height not applied');
    assert.ok(html2.includes('border-left: 4px solid #10b981;'), 'Abstract card color not applied');
    assert.ok(html2.includes('1. Introduction'), 'Decimal heading numbering not applied');
    assert.ok(html2.includes('text-transform: uppercase;'), 'Heading uppercase transform not applied');
    console.log('  -> Passed: Custom options verified.');

    // Test 3: Scraped template injection
    console.log('✓ Test 3: Verifying scraped template wrapper injection & mobile responsiveness...');
    const mockTemplate = {
      targetUrl: 'https://nature.example.com/articles/s41586-024',
      stylesheets: ['https://nature.example.com/css/main.css'],
      inlineStyles: ['nav.journal-nav { background: #000; }'],
      headerHtml: '<nav class="journal-nav">Brand Header</nav>',
      footerHtml: '<footer class="journal-footer">Brand Footer</footer>',
      fullPageWrapperHtml: '<!DOCTYPE html><html><head><title>Scraped</title></head><body><div class="journal-site"><!-- GALLEY_ARTICLE_BODY_PLACEHOLDER --></div></body></html>',
      isFallbackHeader: false,
    };
    const html3 = assembleGalleyHtml(mockPaper, mockTemplate);
    assert.ok(html3.includes('<div class="journal-site">'), 'Placeholder was not replaced inside wrapper');
    assert.ok(html3.includes('Mobile-Optimized Academic Galley Publishing'), 'Paper title missing from wrapped template');
    assert.ok(html3.includes('galley-popover-styles'), 'Popover styles missing from wrapped template head');
    assert.ok(html3.includes('<meta name="viewport" content="width=device-width, initial-scale=1.0">'), 'Viewport meta tag not injected into scraped template');
    assert.ok(html3.includes('@media (max-width: 640px)'), 'Mobile responsive media query missing from scraped template');
    assert.ok(html3.includes('.galley-figure-img { max-width: 100% !important; min-width: 0 !important;'), 'Mobile figure responsiveness missing from scraped template');
    console.log('  -> Passed: Scraped template wrapper & mobile responsiveness verified.');

    // Test 4: Empty edge case (minimal paper)
    console.log('✓ Test 4: Verifying edge case with empty paper fields...');
    const emptyPaper = {
      fileName: 'minimal.docx',
      fileSizeBytes: 1024,
      pageCount: 1,
      title: '',
      authors: [],
      abstract: '',
      sections: [],
      figures: [],
      footnotes: [],
    };
    const html4 = assembleGalleyHtml(emptyPaper, null);
    assert.ok(html4.includes('<!DOCTYPE html>'), 'Valid HTML not generated for minimal paper');
    assert.ok(html4.includes('<article class="galley-article-body"'), 'Body container missing for minimal paper');
    console.log('  -> Passed: Edge case handled gracefully.');

    // Test 5: Mobile architectural integrity verification
    console.log('✓ Test 5: Verifying mobile architectural integrity (tokens, safe areas, layout limits)...');
    const fs = await import('node:fs/promises');
    
    // 5a: index.html viewport-fit=cover
    const indexHtml = await fs.readFile('./index.html', 'utf-8');
    assert.ok(indexHtml.includes('viewport-fit=cover'), 'index.html missing viewport-fit=cover');

    // 5b: tokens.css layout tokens
    const tokensCss = await fs.readFile('./src/shared/styles/tokens.css', 'utf-8');
    assert.ok(tokensCss.includes('--header-height'), 'tokens.css missing --header-height token');
    assert.ok(tokensCss.includes('--tabbar-height'), 'tokens.css missing --tabbar-height token');

    // 5c: App.module.css mobile collapse guard and relative container
    const appCss = await fs.readFile('./src/App.module.css', 'utf-8');
    assert.ok(appCss.includes('display: flex !important;'), 'App.module.css missing mobile override for collapsed panel');
    assert.ok(!appCss.includes('-9999px'), 'App.module.css should not use -9999px offscreen hack');

    // 5d: MobileTabBar.module.css uses dynamic header height
    const tabBarCss = await fs.readFile('./src/shared/components/MobileTabBar.module.css', 'utf-8');
    assert.ok(tabBarCss.includes('top: var(--header-height'), 'MobileTabBar.module.css missing dynamic top header height');

    // 5e: Strict < 300 line count verification
    const filesToCheck = [
      './src/features/galley-builder/services/galleyAssembler.ts',
      './src/features/galley-builder/services/galleyStyles.ts',
      './src/features/galley-builder/services/authorBioExtractor.ts',
      './src/features/galley-builder/services/authorBioInjector.ts',
      './src/features/galley-builder/hooks/useAuthorOrcids.ts',
      './src/features/galley-builder/components/AuthorOrcidCard.tsx',
      './src/features/galley-builder/components/AuthorBioField.tsx',
      './src/features/galley-builder/services/bioEditorCommands.ts',
      './src/shared/utils/authorBioUtils.ts',
      './src/shared/utils/authorBioRichText.ts',
      './src/shared/utils/stringUtils.ts',
      './src/features/docx-ingestion/services/docxDocumentParser.ts',
      './src/features/journal-scraper/services/authorExtractor.ts',
      './src/features/journal-scraper/services/domSanitizer.ts',
      './src/features/journal-scraper/services/domAssetSanitizer.ts',
      './src/features/export-bundle/services/exportSanitizer.ts',
      './src/features/preview-sandbox/components/PreviewSandbox.tsx',
      './src/features/preview-sandbox/components/EditorToolbar.tsx',
      './src/App.tsx',
    ];
    for (const f of filesToCheck) {
      const content = await fs.readFile(f, 'utf-8');
      const lines = content.split('\n').length;
      assert.ok(lines <= 300, `${f} exceeds 300 lines limit (has ${lines} lines)`);
    }
    console.log('  -> Passed: Mobile architectural integrity verified.');

    // Test 6: Panel accessibility attributes (aria-hidden) responsive verification
    console.log('✓ Test 6: Verifying panel accessibility attributes (aria-hidden) responsive behavior...');
    const appTsxContent = await fs.readFile('./src/App.tsx', 'utf-8');
    assert.ok(appTsxContent.includes('isControlsHidden = isMobile ? mobileTab === \'preview\' : isLeftPanelCollapsed'), 'App.tsx missing isControlsHidden responsive calculation');
    assert.ok(appTsxContent.includes('isPreviewHidden = isMobile ? mobileTab === \'controls\' : false'), 'App.tsx missing isPreviewHidden responsive calculation');
    assert.ok(appTsxContent.includes('aria-hidden={isControlsHidden}'), 'panel-controls missing aria-hidden={isControlsHidden}');
    assert.ok(appTsxContent.includes('aria-hidden={isPreviewHidden}'), 'panel-preview missing aria-hidden={isPreviewHidden}');

    // Functional SSR render verification of both panels across desktop and mobile scenarios
    const { renderToString } = await import('react-dom/server');
    const React = (await import('react')).default;

    const runPanelA11yScenario = async (isMobileMatch, collapsedStorage, initialMobileTab = 'controls') => {
      globalThis.window = {
        matchMedia: (query) => ({
          matches: query.includes('1080') ? isMobileMatch : false,
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }),
        addEventListener: () => {},
        removeEventListener: () => {},
      };
      globalThis.localStorage = {
        getItem: (key) => (key === 'galley_left_panel_collapsed' ? collapsedStorage : null),
        setItem: () => {},
        removeItem: () => {},
      };

      const mod = await server.ssrLoadModule('./src/App.tsx');
      const html = renderToString(React.createElement(mod.App, { initialMobileTab }));
      const controlsMatch = html.match(/id="panel-controls"[^>]*aria-hidden="([^"]+)"/);
      const previewMatch = html.match(/id="panel-preview"[^>]*aria-hidden="([^"]+)"/);
      const controlsRoleMatch = html.match(/id="panel-controls"[^>]*role="([^"]+)"/);
      const previewRoleMatch = html.match(/id="panel-preview"[^>]*role="([^"]+)"/);
      return {
        controlsAriaHidden: controlsMatch ? controlsMatch[1] : null,
        previewAriaHidden: previewMatch ? previewMatch[1] : null,
        controlsRole: controlsRoleMatch ? controlsRoleMatch[1] : null,
        previewRole: previewRoleMatch ? previewRoleMatch[1] : null,
        html,
      };
    };

    // Scenario A: Mobile controls tab with desktop collapsed=true persisted in storage
    const mobileControlsScenario = await runPanelA11yScenario(true, 'true', 'controls');
    assert.equal(mobileControlsScenario.controlsAriaHidden, 'false', 'panel-controls should not be aria-hidden on mobile controls tab');
    assert.equal(mobileControlsScenario.previewAriaHidden, 'true', 'panel-preview should be aria-hidden on mobile controls tab');
    assert.equal(mobileControlsScenario.controlsRole, 'tabpanel', 'panel-controls should have role=tabpanel on mobile');
    assert.ok(mobileControlsScenario.html.includes('aria-labelledby="tab-controls"'), 'panel-controls should have aria-labelledby=tab-controls on mobile');

    // Scenario B: Desktop with collapsed=true
    const desktopCollapsedScenario = await runPanelA11yScenario(false, 'true');
    assert.equal(desktopCollapsedScenario.controlsAriaHidden, 'true', 'panel-controls should be aria-hidden on desktop when collapsed');
    assert.equal(desktopCollapsedScenario.previewAriaHidden, 'false', 'panel-preview should never be aria-hidden on desktop');
    assert.equal(desktopCollapsedScenario.controlsRole, 'region', 'panel-controls should have role=region on desktop');
    assert.ok(desktopCollapsedScenario.html.includes('aria-label="Galley Generation Wizard Controls"'), 'panel-controls should have desktop aria-label');

    // Scenario C: Desktop with collapsed=false
    const desktopExpandedScenario = await runPanelA11yScenario(false, 'false');
    assert.equal(desktopExpandedScenario.controlsAriaHidden, 'false', 'panel-controls should not be aria-hidden on desktop when expanded');
    assert.equal(desktopExpandedScenario.previewAriaHidden, 'false', 'panel-preview should not be aria-hidden on desktop when expanded');

    // Scenario D: Mobile preview tab with desktop collapsed=false
    const mobilePreviewScenario = await runPanelA11yScenario(true, 'false', 'preview');
    assert.equal(mobilePreviewScenario.controlsAriaHidden, 'true', 'panel-controls should be aria-hidden on mobile preview tab');
    assert.equal(mobilePreviewScenario.previewAriaHidden, 'false', 'panel-preview should not be aria-hidden on mobile preview tab');
    assert.equal(mobilePreviewScenario.previewRole, 'tabpanel', 'panel-preview should have role=tabpanel on mobile');
    assert.ok(mobilePreviewScenario.html.includes('aria-labelledby="tab-preview"'), 'panel-preview should have aria-labelledby=tab-preview on mobile');

    // Scenario E: Mobile preview tab with desktop collapsed=true in storage
    const mobilePreviewCollapsedStorageScenario = await runPanelA11yScenario(true, 'true', 'preview');
    assert.equal(mobilePreviewCollapsedStorageScenario.controlsAriaHidden, 'true', 'panel-controls should remain aria-hidden on mobile preview tab');
    assert.equal(mobilePreviewCollapsedStorageScenario.previewAriaHidden, 'false', 'panel-preview should remain visible on mobile preview tab');

    console.log('  -> Passed: Panel aria-hidden and responsive roles/labels verified.');

    // Test 7: ORCID normalization, candidate scoring, and OJS HTML injection
    console.log('✓ Test 7: Verifying ORCID utilities, scoring, and OJS HTML injection...');
    const { normalizeOrcidUrl, isValidOrcidChecksum } = await server.ssrLoadModule('./src/shared/utils/orcidUtils.ts');
    const { selectBestCandidate, scoreNameMatch, scoreAffiliationMatch } = await server.ssrLoadModule('./src/features/journal-scraper/services/orcidScoring.ts');

    assert.equal(normalizeOrcidUrl('0000-0002-8891-7440'), 'https://orcid.org/0000-0002-8891-7440');
    assert.equal(normalizeOrcidUrl('http://orcid.org/0000-0002-8891-7440/'), 'https://orcid.org/0000-0002-8891-7440');
    assert.equal(normalizeOrcidUrl('0000-0002-8891-7441'), null, 'Invalid ORCID checksum should be rejected');
    assert.equal(isValidOrcidChecksum('0000-0002-8891-7440'), true);

    assert.equal(scoreNameMatch('Sonia Ryang', 'Sonia Ryang'), 50);
    assert.equal(scoreNameMatch('Sonia Ryang', 'Ryang, Sonia'), 50);
    assert.ok(scoreAffiliationMatch('Rice University', ['Rice University', 'Johns Hopkins University']) >= 35);
    assert.equal(
      selectBestCandidate(
        [
          { orcidUrl: 'https://orcid.org/0000-0002-8891-7440', nameScore: 50, affiliationScore: 40, worksCount: 120 },
          { orcidUrl: 'https://orcid.org/0000-0001-0000-000X', nameScore: 50, affiliationScore: 0, worksCount: 200 },
        ],
        true
      ),
      'https://orcid.org/0000-0002-8891-7440',
      'Should select candidate matching affiliation'
    );
    assert.equal(
      selectBestCandidate(
        [
          { orcidUrl: 'https://orcid.org/0000-0002-8891-7440', nameScore: 50, affiliationScore: 0, worksCount: 50 },
          { orcidUrl: 'https://orcid.org/0000-0001-0000-000X', nameScore: 50, affiliationScore: 0, worksCount: 50 },
        ],
        false
      ),
      null,
      'Should not guess among ambiguous exact-name matches without affiliation'
    );

    const ojsTemplate = {
      targetUrl: 'https://transnationalasia.rice.edu/index.php/ta/article/view/161',
      pageTitle: 'Introduction | Transnational Asia',
      stylesheets: ['https://transnationalasia.rice.edu/plugins/generic/orcidProfile/css/orcidProfile.css?v=3.3.0.24'],
      inlineStyles: [],
      headerHtml: '<header class="main-header">TA</header>',
      footerHtml: '<footer class="site-footer">TA</footer>',
      fullPageWrapperHtml: `<!DOCTYPE html><html><head><title>Introduction</title></head><body><ul class="authors-string"><li><a class="author-string-href" href="#author-1"><span>Sonia Ryang</span><sup class="author-symbol author-plus">+</sup><sup class="author-symbol author-minus hide">−</sup></a></li></ul><div class="article-details-authors"><div class="article-details-author hideAuthor" id="author-1"><div class="article-details-author-name small-screen">Sonia Ryang</div><div class="article-details-author-affiliation">Rice University</div></div></div><div id="articleMain"><!-- GALLEY_ARTICLE_BODY_PLACEHOLDER --></div></body></html>`,
      authors: [{ id: 'author-1', name: 'Sonia Ryang', affiliation: 'Rice University' }],
    };

    const soniaPaper = {
      ...mockPaper,
      title: 'Introduction: Abortion in East Asia',
      authors: ['Sonia Ryang'],
    };

    const resolvedAuthors = [
      {
        id: 'author-1',
        name: 'Sonia Ryang',
        affiliation: 'Rice University',
        orcid: 'https://orcid.org/0000-0002-8891-7440',
        orcidSource: 'auto',
      },
    ];

    const htmlWithOrcid = assembleGalleyHtml(soniaPaper, ojsTemplate, undefined, resolvedAuthors);
    assert.ok(
      htmlWithOrcid.includes('<a class="orcidImage" href="https://orcid.org/0000-0002-8891-7440" target="_blank"'),
      'Missing .orcidImage link in ul.authors-string'
    );
    assert.ok(
      htmlWithOrcid.includes('<svg class="orcid_icon" viewBox="0 0 256 256" aria-hidden="true">'),
      'Missing .orcid_icon SVG icon'
    );
    assert.ok(
      htmlWithOrcid.includes('<div class="article-details-author-orcid"><a href="https://orcid.org/0000-0002-8891-7440" target="_blank"'),
      'Missing .article-details-author-orcid block in .article-details-authors'
    );
    console.log('  -> Passed: ORCID utilities, scoring, and OJS HTML injection verified.');

    // Test 8: Typography defaults, button order, and scraped journal theme font default
    console.log('✓ Test 8: Verifying typography defaults, alignment button order, and scraped font default...');
    const { DEFAULT_GALLEY_OPTIONS, getDefaultGalleyOptions, loadSavedGalleyOptions } = await server.ssrLoadModule(
      './src/features/galley-builder/services/galleyOptionsStorage.ts'
    );
    const { TypographyCard } = await server.ssrLoadModule(
      './src/features/galley-builder/components/cards/TypographyCard.tsx'
    );

    assert.equal(DEFAULT_GALLEY_OPTIONS.textAlign, 'left', 'Default textAlign should be left');
    assert.equal(DEFAULT_GALLEY_OPTIONS.fontFamily, 'serif', 'Default fontFamily without scraped template should be serif');
    assert.equal(getDefaultGalleyOptions(false).fontFamily, 'serif', 'Default fontFamily before scrape should be serif');
    assert.equal(getDefaultGalleyOptions(true).fontFamily, 'inherit', 'Default fontFamily after successful scrape should be inherit');
    assert.equal(getDefaultGalleyOptions(true).textAlign, 'left', 'Default textAlign after scrape should remain left');

    // Verify loadSavedGalleyOptions resets stale 'inherit' when no scraped template is active
    globalThis.localStorage = {
      getItem: () => JSON.stringify({ textAlign: 'left', fontFamily: 'inherit' }),
      setItem: () => {},
      removeItem: () => {},
    };
    assert.equal(loadSavedGalleyOptions(false).fontFamily, 'serif', 'Stale inherit font should fall back to serif before scraping');
    assert.equal(loadSavedGalleyOptions(true).fontFamily, 'inherit', 'Saved inherit font should remain inherit when template is scraped');

    // Verify assembleGalleyHtml defaults
    assert.ok(html1.includes('text-align: left;'), 'assembleGalleyHtml without options should default to text-align: left');
    assert.ok(html1.includes("'Merriweather', 'Lora', Georgia, serif"), 'assembleGalleyHtml without template should default to Academic Serif');
    assert.ok(html3.includes('font-family: inherit;'), 'assembleGalleyHtml with scraped template should default to scraped journal theme font (inherit)');
    const fallbackTemplate = { ...mockTemplate, isScrapeFallback: true };
    const htmlFallback = assembleGalleyHtml(mockPaper, fallbackTemplate);
    assert.ok(htmlFallback.includes("'Merriweather', 'Lora', Georgia, serif"), 'assembleGalleyHtml with fallback template should keep Academic Serif default');

    // Verify TypographyCard renders Left-Aligned button before Justified button
    const typographyHtml = renderToString(
      React.createElement(TypographyCard, {
        options: DEFAULT_GALLEY_OPTIONS,
        onOptionsChange: () => {},
      })
    );
    const leftIdx = typographyHtml.indexOf('Left-Aligned');
    const justifyIdx = typographyHtml.indexOf('Justified');
    assert.ok(leftIdx > -1 && justifyIdx > -1, 'Both alignment buttons should render');
    assert.ok(leftIdx < justifyIdx, 'Left-Aligned button should appear to the left of Justified button');
    console.log('  -> Passed: Typography defaults, button order, and scraped font default verified.');

    // Test 9: OJS htmlArticleGalley full-width layout override & article chrome preservation
    console.log('✓ Test 9: Verifying OJS full-width body overrides, container protection, and template sanitization...');
    assert.ok(
      html3.includes('html, body { max-width: 100% !important; }'),
      'Scraped template galley must override OJS default.css body max-width cap'
    );
    assert.ok(
      html3.includes('@media (min-width: 992px)') && html3.includes('html body { max-width: 100% !important; margin: 0 auto; }'),
      'Scraped template galley must override OJS default.css desktop 768px body cap'
    );
    assert.ok(
      html3.includes('@media (min-width: 768px) and (max-width: 991px)'),
      'Scraped template galley must override OJS default.css tablet 600px body cap'
    );
    assert.ok(
      html1.includes('html, body { max-width: 100% !important; }'),
      'Fallback template galley must also override OJS default.css body max-width cap'
    );
    assert.ok(
      html3.includes('#articleMain, .galley-article-body { max-width: 100%; overflow-wrap: break-word; word-wrap: break-word; }'),
      'Galley must protect #articleMain from horizontal overflow'
    );
    assert.ok(
      html3.includes('.article-details-license img'),
      'Galley styles must protect OJS license badge image sizing'
    );
    assert.ok(
      html3.includes('.footnotes { margin-top: 3.5rem; padding-top: 1.5rem; border-top: 2px solid #e2e8f0; font-family: inherit; }'),
      'Footnotes section should inherit journal/article font family'
    );

    const domSanitizerSrc = await fs.readFile('./src/features/journal-scraper/services/domSanitizer.ts', 'utf-8');
    const domAssetSanitizerSrc = await fs.readFile('./src/features/journal-scraper/services/domAssetSanitizer.ts', 'utf-8');
    assert.ok(
      domSanitizerSrc.includes('.article-details-abstract'),
      'domSanitizer must inject body inside .article-details-abstract when present to preserve OJS PDF/license blocks'
    );
    assert.ok(
      domSanitizerSrc.includes('sanitizeJournalScripts(doc, baseUrl)'),
      'domSanitizer must preserve safe journal UI scripts via sanitizeJournalScripts'
    );
    assert.ok(
      domAssetSanitizerSrc.includes("a.setAttribute('target', '_parent')"),
      'domAssetSanitizer must set target="_parent" on scraped template links for OJS iframe compatibility'
    );
    assert.ok(
      domAssetSanitizerSrc.includes('data-json-href'),
      'domAssetSanitizer must resolve relative data-json-href attributes for OJS citationStyleLanguage'
    );
    console.log('  -> Passed: OJS full-width overrides and template preservation verified.');

    // Test 10: Safe journal UI script allowlisting for OJS interactive widgets (More Citation Formats)
    console.log('✓ Test 10: Verifying safe journal script sanitization for citation dropdown & OJS widgets...');
    const { resolveAllowedScriptUrl } = await server.ssrLoadModule(
      './src/features/journal-scraper/services/domAssetSanitizer.ts'
    );
    const ojsBaseUrl = new URL('https://transnationalasia.rice.edu/index.php/ta/article/view/161');

    // Same-origin OJS HealthSciences & citationStyleLanguage scripts must be kept with absolute URLs
    assert.equal(
      resolveAllowedScriptUrl(
        '/plugins/generic/citationStyleLanguage/js/articleCitation.js?v=3.3.0.24',
        ojsBaseUrl
      ),
      'https://transnationalasia.rice.edu/plugins/generic/citationStyleLanguage/js/articleCitation.js?v=3.3.0.24',
      'Relative same-origin articleCitation.js should be preserved and resolved to absolute URL'
    );
    assert.equal(
      resolveAllowedScriptUrl(
        'https://transnationalasia.rice.edu/plugins/themes/healthSciences/libs/bootstrap.min.js?v=3.3.0.24',
        ojsBaseUrl
      ),
      'https://transnationalasia.rice.edu/plugins/themes/healthSciences/libs/bootstrap.min.js?v=3.3.0.24',
      'Same-origin bootstrap.min.js should be preserved'
    );
    assert.equal(
      resolveAllowedScriptUrl(
        'https://ajax.googleapis.com/ajax/libs/jquery/3.6.0/jquery.min.js',
        ojsBaseUrl
      ),
      'https://ajax.googleapis.com/ajax/libs/jquery/3.6.0/jquery.min.js',
      'Trusted UI library CDN jQuery should be preserved for CDN-enabled OJS sites'
    );

    // Analytics, trackers, untrusted third-party domains, and non-HTTP schemes must be stripped
    assert.equal(
      resolveAllowedScriptUrl('https://www.googletagmanager.com/gtag/js?id=G-12345', ojsBaseUrl),
      null,
      'Google Tag Manager script must be blocked'
    );
    assert.equal(
      resolveAllowedScriptUrl('/plugins/generic/usageStats/js/UsageStatsFrontendHandler.js', ojsBaseUrl),
      null,
      'UsageStats analytics script must be blocked'
    );
    assert.equal(
      resolveAllowedScriptUrl('https://evil.example.com/payload.js', ojsBaseUrl),
      null,
      'Untrusted third-party script must be blocked'
    );
    assert.equal(
      resolveAllowedScriptUrl('javascript:alert(1)', ojsBaseUrl),
      null,
      'javascript: script URL must be blocked'
    );
    console.log('  -> Passed: Safe journal UI script allowlisting verified.');

    // Test 11: Bottom-right version badge rendering
    console.log('✓ Test 11: Verifying subtle bottom-right version badge renders package version...');
    const pkgJson = JSON.parse(await fs.readFile('./package.json', 'utf-8'));
    assert.ok(
      desktopExpandedScenario.html.includes(`v${pkgJson.version}`),
      `App should render version badge with v${pkgJson.version}`
    );
    assert.ok(
      desktopExpandedScenario.html.includes('aria-label="Application version v'),
      'Version badge should include accessible aria-label'
    );
    console.log('  -> Passed: Version badge verified.');

    // Test 12: Author biography auto-detection and OJS Bio toggle/modal injection (161/218 parity)
    console.log('✓ Test 12: Verifying author biography extraction and OJS Bio button/modal injection...');
    const { extractAuthorBiosFromPaper } = await server.ssrLoadModule(
      './src/features/galley-builder/services/authorBioExtractor.ts'
    );
    const { injectAuthorBiosIntoHtml } = await server.ssrLoadModule(
      './src/features/galley-builder/services/authorBioInjector.ts'
    );
    const { formatPlainTextBioToHtml, extractBioPlainText } = await server.ssrLoadModule(
      './src/shared/utils/authorBioUtils.ts'
    );

    // 12a: Real-world 141/219 manuscript pattern (Carol C L Tsang vs Carol C. L. Tsang + Bibliography entry)
    const carolPaper = {
      ...mockPaper,
      title: 'Whose Body Is It? The Politics of Abortion in Late Colonial Hong Kong',
      authors: ['Carol C L Tsang'],
      sections: [
        {
          heading: 'Conclusion',
          paragraphs: [
            { text: 'Nevertheless, the recurring absence of such perspectives reflects the broader dynamics of control.' },
            {
              text: '<i><b>Carol C. L. Tsang</b><b> </b>is a lecturer in the Department of History at the University of Hong Kong. She is a historian of gender and reproductive health in Hong Kong. Her works have been published in</i> Cold War History<i>, and with Hong Kong University Press.</i>',
            },
          ],
        },
        {
          heading: 'Bibliography',
          paragraphs: [
            {
              text: 'Tsang, Carol C. L. “‘Two Is Enough’: Class, Gender and the Nuclear Family Ideal in Cold War Hong Kong.” <i>Cold War History</i> (2025), 1–18.',
            },
          ],
        },
      ],
    };

    const carolTemplate = {
      ...ojsTemplate,
      targetUrl: 'https://transnationalasia.rice.edu/index.php/ta/article/view/141',
      fullPageWrapperHtml: `<!DOCTYPE html><html><head><title>Whose Body Is It?</title></head><body><ul class="authors-string"><li><a class="author-string-href" href="#author-1"><span>Carol C L Tsang</span><sup class="author-symbol author-plus">+</sup><sup class="author-symbol author-minus hide">−</sup></a></li></ul><div class="article-details-authors"><div class="article-details-author hideAuthor" id="author-1"><div class="article-details-author-name small-screen">Carol C L Tsang</div><div class="article-details-author-affiliation">The University of Hong Kong</div><div class="article-details-author-orcid"><a href="https://orcid.org/0009-0002-5190-2728" target="_blank">https://orcid.org/0009-0002-5190-2728</a></div></div></div><div id="articleMain"><!-- GALLEY_ARTICLE_BODY_PLACEHOLDER --></div><footer class="site-footer">TA</footer><div id="loginModal" class="modal fade" tabindex="-1" role="dialog"></div></body></html>`,
      authors: [
        {
          id: 'author-1',
          name: 'Carol C L Tsang',
          affiliation: 'The University of Hong Kong',
          orcid: 'https://orcid.org/0009-0002-5190-2728',
          orcidSource: 'scraped',
        },
      ],
    };

    const carolBios = extractAuthorBiosFromPaper(carolPaper, carolTemplate.authors);
    assert.ok(carolBios.has('author-1'), 'Should auto-detect Carol C. L. Tsang bio despite period difference in initials');
    assert.ok(
      carolBios.get('author-1').includes('lecturer in the Department of History'),
      'Extracted bio should contain the biography paragraph, not the bibliography citation'
    );
    assert.ok(
      !carolBios.get('author-1').includes('Two Is Enough'),
      'Bibliography entry starting with Last, First must not be mistaken for a bio'
    );

    const carolHtml = assembleGalleyHtml(carolPaper, carolTemplate);
    assert.ok(
      carolHtml.includes('<button type="button" class="article-details-bio-toggle" data-toggle="modal" data-target="#authorBiographyModal1">Bio</button>'),
      'Assembled OJS galley must include .article-details-bio-toggle button matching 161/218'
    );
    // Ensure button is placed inside #author-1 AFTER .article-details-author-orcid, not inside .article-details-author-orcid
    const orcidEndIdx = carolHtml.indexOf('https://orcid.org/0009-0002-5190-2728</a></div>');
    const bioBtnIdx = carolHtml.indexOf('<button type="button" class="article-details-bio-toggle"');
    assert.ok(orcidEndIdx > -1 && bioBtnIdx > orcidEndIdx, 'Bio toggle button must appear right after .article-details-author-orcid');

    assert.ok(
      carolHtml.includes('<div class="modal fade" id="authorBiographyModal1" tabindex="-1" role="dialog" aria-labelledby="authorBiographyModalTitle1" aria-hidden="true">'),
      'Assembled OJS galley must include #authorBiographyModal1 Bootstrap modal matching 161/218'
    );
    assert.ok(
      carolHtml.includes('<div class="modal-title" id="authorBiographyModalTitle1">Carol C L Tsang</div>'),
      'Bio modal title should match author name and aria-labelledby'
    );
    assert.ok(
      carolHtml.indexOf('id="authorBiographyModal1"') < carolHtml.indexOf('id="loginModal"'),
      'Bio modal should be inserted before #loginModal matching 161/218'
    );

    // 12b: Real-world 161/218 Sonia Ryang manuscript bio detection
    const soniaBioPaper = {
      ...soniaPaper,
      sections: [
        {
          heading: 'Introduction',
          paragraphs: [
            { text: 'Abortion offers a uniquely productive analytical window.' },
            {
              text: '<strong><em>Sonia Ryang </em></strong><em>is T. T. and W. F. Chao Professor of Asian Studies at Rice University. Her recent publications include </em>Do You Still Love the Great Leader?<em> (2027).</em>',
            },
          ],
        },
        { heading: 'References', paragraphs: [{ text: 'Ryang, Sonia. 2021. Language and Truth.' }] },
      ],
    };
    const soniaBios = extractAuthorBiosFromPaper(soniaBioPaper, ojsTemplate.authors);
    assert.ok(
      soniaBios.get('author-1')?.includes('Chao Professor of Asian Studies'),
      'Should detect Sonia Ryang bio paragraph before References'
    );

    // 12c: Explicit "About the Author" section & plain-text formatting roundtrip
    const explicitBioPaper = {
      ...mockPaper,
      authors: ['Alice Researcher'],
      sections: [
        { heading: 'Introduction', paragraphs: [{ text: 'Body text.' }] },
        {
          heading: 'About the Author',
          paragraphs: [{ text: 'Alice Researcher teaches media studies at State University.' }],
        },
      ],
    };
    const explicitBios = extractAuthorBiosFromPaper(explicitBioPaper, [{ id: 'author-1', name: 'Alice Researcher' }]);
    assert.ok(explicitBios.get('author-1')?.includes('media studies'), 'Should extract bio from explicit About the Author section');

    const manualBioHtml = formatPlainTextBioToHtml('Line 1 & more\n\nParagraph 2');
    assert.equal(manualBioHtml, '<p>Line 1 &amp; more</p>\n<p>Paragraph 2</p>');
    assert.equal(extractBioPlainText(manualBioHtml), 'Line 1 & more\n\nParagraph 2');

    // 12d: Manual clear removes Bio button and modal
    const clearedHtml = injectAuthorBiosIntoHtml(carolHtml, [
      { id: 'author-1', name: 'Carol C L Tsang', bioHtml: undefined, bioSource: 'manual' },
    ]);
    assert.ok(!/<button\b[^>]*article-details-bio-toggle/i.test(clearedHtml), 'Manual bio clear must remove Bio toggle button');
    assert.ok(!clearedHtml.includes('id="authorBiographyModal1"'), 'Manual bio clear must remove Bio modal');

    // 12e: Rich text Bio formatting (bold, italic, underline), sanitization, and SSR toolbar render
    const { normalizeBioRichHtml } = await server.ssrLoadModule(
      './src/shared/utils/authorBioRichText.ts'
    );
    const { AuthorBioField } = await server.ssrLoadModule(
      './src/features/galley-builder/components/AuthorBioField.tsx'
    );

    const richInput = '<p><b>Youlim Kim</b> defended her dissertation on <i>East Asian Futures</i> at <u>Ruhr University Bochum</u>.<script>alert(1)</script></p>';
    const normalizedRich = normalizeBioRichHtml(richInput);
    assert.ok(normalizedRich.includes('<strong>Youlim Kim</strong>'), 'normalizeBioRichHtml should preserve bold as <strong>');
    assert.ok(normalizedRich.includes('<em>East Asian Futures</em>'), 'normalizeBioRichHtml should preserve italic as <em>');
    assert.ok(normalizedRich.includes('<u>Ruhr University Bochum</u>'), 'normalizeBioRichHtml should preserve underline as <u>');
    assert.ok(!normalizedRich.includes('<script'), 'normalizeBioRichHtml must strip script tags');
    assert.equal(normalizeBioRichHtml('<p><br></p>'), '', 'normalizeBioRichHtml should collapse blank HTML to empty string');

    const richBioGalley = injectAuthorBiosIntoHtml(carolHtml, [
      { id: 'author-1', name: 'Carol C L Tsang', bioHtml: normalizedRich, bioSource: 'manual' },
    ]);
    assert.ok(
      richBioGalley.includes('<strong>Youlim Kim</strong>') &&
      richBioGalley.includes('<em>East Asian Futures</em>') &&
      richBioGalley.includes('<u>Ruhr University Bochum</u>'),
      'Injected OJS Bio modal must preserve bold, italic, and underline formatting'
    );
    assert.ok(
      carolHtml.includes('.modal-body b, .modal-body strong { font-weight: 700; }') &&
      carolHtml.includes('.modal-body u { text-decoration: underline;'),
      'Galley styles should explicitly preserve bold, italic, and underline inside .modal-body'
    );

    const bioFieldHtml = renderToString(
      React.createElement(AuthorBioField, {
        author: { id: 'author-1', name: 'Youlim Kim', bioHtml: normalizedRich, bioSource: 'manual' },
        onUpdateBio: () => {},
      })
    );
    assert.ok(bioFieldHtml.includes('role="toolbar"'), 'AuthorBioField should render a formatting toolbar');
    assert.ok(bioFieldHtml.includes('aria-label="Bold"'), 'AuthorBioField toolbar should include Bold button');
    assert.ok(bioFieldHtml.includes('aria-label="Italic"'), 'AuthorBioField toolbar should include Italic button');
    assert.ok(bioFieldHtml.includes('aria-label="Underline"'), 'AuthorBioField toolbar should include Underline button');
    assert.ok(bioFieldHtml.includes('role="textbox"'), 'AuthorBioField should render an accessible rich textbox');

    console.log('  -> Passed: Author biography extraction and OJS Bio modal injection verified.');

    // Test 13: Keywords Header 2, Large, Bold formatting & label stripping
    console.log('✓ Test 13: Verifying Keywords Header 2, Large, Bold heading after Abstract...');
    const {
      ABSTRACT_LABEL_PATTERN,
      KEYWORDS_LABEL_PATTERN,
      isKeywordsPrefix,
      stripLeadingLabel,
    } = await server.ssrLoadModule('./src/shared/utils/stringUtils.ts');

    // 13a: Label detection & balanced HTML stripping
    assert.equal(isKeywordsPrefix('Keywords: Abortion, Policy'), true);
    assert.equal(isKeywordsPrefix('Keywords'), true);
    assert.equal(isKeywordsPrefix('Key words: Abortion, Policy'), true);
    assert.equal(isKeywordsPrefix('Key-words: Abortion, Policy'), true);
    assert.equal(isKeywordsPrefix('keywords: abortion'), true);
    assert.equal(isKeywordsPrefix('keywords used in newspaper articles'), false);

    assert.equal(
      stripLeadingLabel('<b>Keywords:</b> Abortion, Demographic Policies', KEYWORDS_LABEL_PATTERN),
      'Abortion, Demographic Policies'
    );
    assert.equal(
      stripLeadingLabel('<strong><i>Keywords</i>:</strong> Abortion, Policy', KEYWORDS_LABEL_PATTERN),
      'Abortion, Policy'
    );
    assert.equal(stripLeadingLabel('<b>Keywords</b>', KEYWORDS_LABEL_PATTERN), '');
    assert.equal(
      stripLeadingLabel('Keywords: <i>Abortion</i>, South Korea', KEYWORDS_LABEL_PATTERN),
      '<i>Abortion</i>, South Korea'
    );
    assert.equal(
      stripLeadingLabel('<b>Keywords: Abortion, South Korea</b>', KEYWORDS_LABEL_PATTERN),
      '<b>Abortion, South Korea</b>'
    );
    assert.equal(stripLeadingLabel('<b>Abstract</b>', ABSTRACT_LABEL_PATTERN), '');

    // 13b: Assembled HTML renders Keywords after Abstract with Header 2, Large, Bold "Keywords"
    const paperWithKeywords = {
      ...mockPaper,
      keywords: 'Abortion, Demographic Policies, Family Planning, Newspaper, Gender, South Korea',
    };
    const kwHtml = assembleGalleyHtml(paperWithKeywords, null);
    const abstractIdx = kwHtml.indexOf('class="galley-article-abstract"');
    const keywordsIdx = kwHtml.indexOf('class="galley-article-keywords"');
    const introIdx = kwHtml.indexOf('>Introduction</h2>');
    assert.ok(abstractIdx !== -1 && keywordsIdx !== -1 && introIdx !== -1, 'Abstract, Keywords, and Introduction should all render');
    assert.ok(abstractIdx < keywordsIdx && keywordsIdx < introIdx, 'Keywords block must appear after Abstract and before Introduction');
    assert.ok(
      kwHtml.includes('<h2 class="galley-heading galley-keywords-heading" style="font-size: large; font-weight: 700; margin-top: 0; margin-bottom: 0.75rem; ">Keywords</h2>'),
      'Keywords heading must be an <h2> with font-size: large and font-weight: 700 and exact text "Keywords"'
    );
    assert.ok(
      kwHtml.includes('Abortion, Demographic Policies, Family Planning, Newspaper, Gender, South Korea'),
      'Keywords list text must render below Keywords heading'
    );
    assert.ok(
      !kwHtml.includes('<strong>Keywords:</strong>'),
      'Keywords must not be rendered as inline <strong>Keywords:</strong> inside Abstract paragraph'
    );
    assert.ok(
      kwHtml.includes('.galley-keywords-heading { font-size: large !important; margin-top: 0 !important; }'),
      'Mobile CSS must preserve large font size for Keywords heading'
    );

    // 13c: Legacy inline keywords inside paper.abstract fallback cleanly splits into Keywords block
    const legacyKeywordsPaper = {
      ...mockPaper,
      abstract: 'Abstract body text.<br><br><strong>Keywords:</strong> Abortion, South Korea',
    };
    const legacyKwHtml = assembleGalleyHtml(legacyKeywordsPaper, null);
    assert.ok(legacyKwHtml.includes('class="galley-article-keywords"'), 'Legacy inline keywords should be split into Keywords block');
    assert.ok(legacyKwHtml.includes('>Keywords</h2>'), 'Legacy inline keywords should be preceded by Keywords h2 heading');
    assert.ok(!legacyKwHtml.includes('<strong>Keywords:</strong>'), 'Legacy inline <strong>Keywords:</strong> label should be removed');

    // 13d: Options integration (showAbstractInBody, headingTransform, headingNumbering)
    const hiddenAbsHtml = assembleGalleyHtml(paperWithKeywords, null, {
      ...customOptions,
      showAbstractInBody: false,
    });
    assert.ok(!hiddenAbsHtml.includes('class="galley-article-keywords"'), 'Keywords block should hide when showAbstractInBody is false');

    const transformedKwHtml = assembleGalleyHtml(paperWithKeywords, null, customOptions);
    assert.ok(
      transformedKwHtml.includes('galley-keywords-heading" style="font-size: large; font-weight: 700; margin-top: 0; margin-bottom: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em;">Keywords</h2>'),
      'Keywords heading should respect uppercase headingTransform and remain unnumbered'
    );
    assert.ok(transformedKwHtml.includes('1. Introduction'), 'Section numbering should start at Introduction, not Keywords');

    console.log('  -> Passed: Keywords Header 2, Large, Bold heading and parsing verified.');

    // Test 14: DOCX long figure captions (>500 chars) & exact document-order figure placement
    console.log('✓ Test 14: Verifying DOCX long captions (>500 chars) and inline document-order figure placement...');
    const { extractDocxFigures } = await server.ssrLoadModule('./src/features/docx-ingestion/services/docxFigureExtractor.ts');

    const longCaption1 =
      'Figure 1. Ippen hijiri-e (Illustrated Biography of the Holy Man Ippen) by En’i, scroll 4, part 5; 1299. ' +
      'Ippen’s first dancing chant at a samurai’s residence; 1279. There is not yet any dedicated space or strong ' +
      'distinction between performers and audience. Descending a veranda on the left, Ippen strikes a bowl with a stick. ' +
      'Behind the dancers is a grave mound, suggesting prayers for repose of the deceased. ' +
      '(Source: National Diet Library Digital Collections, frame 32, from a 1913–1915 color copy of an 1840 copy of the 1299 original. Public domain. Image cropped by author.)';
    assert.ok(longCaption1.length > 500, 'Test fixture caption 1 must exceed 500 characters');

    const longCaption2 =
      'Figure 2. Odori nembutsu (dancing Buddhist chant) of Pure Land Buddhist “Time Sect” (Ji-shū); Illustrated Biography of the Holy Man Ippen, scroll 7, part 1. ' +
      'The first part of Ippen’s 1284 visit to Kyoto. Passing through Sekidera in Ōmi, warrior monks of nearby Miidera came to defend Ippen’s service, scheduled for 7 days, though it lasted 3 weeks. ' +
      'A roofed performance space called a “dance hut” reminiscent of a Noh stage (see Figure 6), here appears in the middle of a pond connected to land by a bridgeway. ' +
      '(Source: Tokyo National Museum, via Wikimedia Commons. Public Domain Mark 1.0. Image cropped by author.)';
    assert.ok(longCaption2.length > 500, 'Test fixture caption 2 must exceed 500 characters');

    const fakeMedia = (name) => [{
      rId: `rId-${name}`,
      fileName: `${name}.png`,
      dataUrl: `data:image/png;base64,FAKE_${name.toUpperCase()}`,
      contentType: 'image/png',
    }];

    const docxRawParagraphs = [
      { html: '<b>Table 1.</b> Spectrum', plainText: 'Table 1. Spectrum', styleId: 'Caption', isCaption: true },
      { html: '<table><tr><td>Cell</td></tr></table>', plainText: 'Cell', isTable: true },
      { html: 'Early text mentioning (see Figure 5) before Figure 1.', plainText: 'Early text mentioning (see Figure 5) before Figure 1.' },
      { html: 'Text mentioning Figure 1 and later Figure 2 and Figure 6.', plainText: 'Text mentioning Figure 1 and later Figure 2 and Figure 6.' },
      { html: '', plainText: '', drawingMedia: fakeMedia('img1') },
      { html: `<b>Figure 1.</b> ${longCaption1.slice(10)}`, plainText: longCaption1, styleId: 'Caption', isCaption: true },
      { html: '', plainText: '', drawingMedia: fakeMedia('img2') },
      { html: `<b>Figure 2.</b> ${longCaption2.slice(10)}`, plainText: longCaption2, styleId: 'Caption', isCaption: true },
      { html: '', plainText: '', drawingMedia: fakeMedia('img5') },
      { html: '<b>Figure 5.</b> Short caption for Figure 5.', plainText: 'Figure 5. Short caption for Figure 5.', styleId: 'Caption', isCaption: true },
      { html: '', plainText: '', drawingMedia: fakeMedia('img6') },
      { html: '<b>Figure 6.</b> Unstyled long caption. ' + 'x'.repeat(550), plainText: 'Figure 6. Unstyled long caption. ' + 'x'.repeat(550) },
    ];

    const extracted = extractDocxFigures(docxRawParagraphs);
    assert.equal(extracted.figures.length, 4, 'Should extract all 4 figures');
    assert.deepEqual(
      extracted.figures.map((f) => f.id),
      ['fig-1', 'fig-2', 'fig-5', 'fig-6'],
      'Extracted figure IDs should preserve exact document order'
    );
    assert.ok(extracted.figures[0].caption.includes('Ippen hijiri-e'), 'Figure 1 long Caption-styled caption (>500 chars) must be attached');
    assert.ok(extracted.figures[1].caption.includes('Odori nembutsu'), 'Figure 2 long Caption-styled caption (>500 chars) must be attached');
    assert.ok(extracted.figures[3].caption.includes('Unstyled long caption'), 'Figure 6 long unstyled numbered caption (>500 chars) must be attached');
    assert.equal(extracted.captionParagraphIndices.has(0), false, 'Table 1 Caption must not be consumed as a figure caption');
    assert.equal(extracted.captionParagraphIndices.has(5), true, 'Figure 1 caption paragraph must be consumed');
    assert.equal(extracted.captionParagraphIndices.has(7), true, 'Figure 2 caption paragraph must be consumed');
    assert.equal(extracted.captionParagraphIndices.has(9), true, 'Figure 5 caption paragraph must be consumed');
    assert.equal(extracted.captionParagraphIndices.has(11), true, 'Figure 6 caption paragraph must be consumed');
    assert.equal(extracted.figureAnchors.get(4)?.[0]?.id, 'fig-1', 'Figure 1 must anchor at paragraph index 4');
    assert.equal(extracted.figureAnchors.get(6)?.[0]?.id, 'fig-2', 'Figure 2 must anchor at paragraph index 6');
    assert.equal(extracted.figureAnchors.get(8)?.[0]?.id, 'fig-5', 'Figure 5 must anchor at paragraph index 8');
    assert.equal(extracted.figureAnchors.get(10)?.[0]?.id, 'fig-6', 'Figure 6 must anchor at paragraph index 10');

    // Verify galleyAssembler places anchored DOCX figures strictly at their inline positions, not at early text mentions
    const anchoredPaper = {
      ...mockPaper,
      fileName: 'noh-with-the-flow.docx',
      sections: [
        {
          heading: 'Trance and Flow',
          paragraphs: [
            { text: 'Paragraph A mentions (see Figure 5) first.' },
            { text: 'Paragraph B mentions (see Figure 1) and (see Figure 6).' },
            { text: '', figureId: 'fig-1' },
            { text: '', figureId: 'fig-2' },
            { text: '', figureId: 'fig-5' },
            { text: '', figureId: 'fig-6' },
          ],
        },
        {
          heading: 'Okina',
          paragraphs: [
            { text: 'Next section prose referencing Figures 8 and 9.' },
          ],
        },
      ],
      figures: extracted.figures,
    };

    const anchoredHtml = assembleGalleyHtml(anchoredPaper, null);
    const paraAIdx = anchoredHtml.indexOf('Paragraph A mentions');
    const paraBIdx = anchoredHtml.indexOf('Paragraph B mentions');
    const fig1Idx = anchoredHtml.indexOf('id="fig-1"');
    const fig2Idx = anchoredHtml.indexOf('id="fig-2"');
    const fig5Idx = anchoredHtml.indexOf('id="fig-5"');
    const fig6Idx = anchoredHtml.indexOf('id="fig-6"');
    const okinaIdx = anchoredHtml.indexOf('>Okina</h2>');

    assert.ok(paraAIdx < paraBIdx, 'Paragraph A must precede Paragraph B');
    assert.ok(paraBIdx < fig1Idx, 'Figure 1 must appear after Paragraph B (not pulled earlier)');
    assert.ok(fig1Idx < fig2Idx && fig2Idx < fig5Idx && fig5Idx < fig6Idx, 'Figures must appear in strict document order (1 -> 2 -> 5 -> 6), not jumbled by early text mentions');
    assert.ok(fig6Idx < okinaIdx, 'Figures must remain in their original section before Okina');
    assert.ok(!anchoredHtml.includes('galley-figures-gallery'), 'No anchored DOCX figures should be dumped into the bottom gallery');

    console.log('  -> Passed: DOCX long captions and inline document-order figure placement verified.');

    // Test 15: DOCX OOXML style-inherited italicization in Caption and Emphasis runs
    console.log('✓ Test 15: Verifying DOCX style-inherited italicization in Caption and Emphasis styles...');
    const { resolveEffectiveRunFormatting } = await server.ssrLoadModule('./src/features/docx-ingestion/services/docxRunParser.ts');

    const makeMockRPr = (entries) => ({
      getElementsByTagName(tag) {
        return entries
          .filter((e) => e.tag === tag)
          .map((e) => ({
            getAttribute(attr) {
              return Object.prototype.hasOwnProperty.call(e.attrs || {}, attr) ? e.attrs[attr] : null;
            },
          }));
      },
    });

    const mockStylesMap = new Map([
      ['Caption', { styleId: 'Caption', name: 'caption', type: 'paragraph', isCaption: true, runFormatting: { italic: true } }],
      ['Emphasis', { styleId: 'Emphasis', name: 'Emphasis', type: 'character', runFormatting: { italic: true } }],
      ['Normal', { styleId: 'Normal', name: 'Normal', type: 'paragraph' }],
    ]);

    // Run inside Caption with NO <w:i> inherits italic=true from Caption paragraph style
    const captionInherited = resolveEffectiveRunFormatting(makeMockRPr([]), mockStylesMap, 'Caption');
    assert.equal(captionInherited.isItalic, true, 'Run inside italic Caption style without w:i override must inherit italic');

    // Run inside Caption with explicit <w:i w:val="0"/> overrides italic to false
    const captionReset = resolveEffectiveRunFormatting(
      makeMockRPr([{ tag: 'w:b' }, { tag: 'w:i', attrs: { 'w:val': '0' } }]),
      mockStylesMap,
      'Caption'
    );
    assert.equal(captionReset.isBold, true, 'Direct w:b must enable bold');
    assert.equal(captionReset.isItalic, false, 'Explicit w:i val="0" inside Caption must disable inherited italic');

    // Run inside Normal with character style rStyle="Emphasis" inherits italic=true
    const emphasisRun = resolveEffectiveRunFormatting(
      makeMockRPr([{ tag: 'w:rStyle', attrs: { 'w:val': 'Emphasis' } }]),
      mockStylesMap,
      'Normal'
    );
    assert.equal(emphasisRun.isItalic, true, 'Run with character style Emphasis must inherit italic');

    // Run with rStyle="Emphasis" AND explicit <w:i w:val="0"/> overrides italic to false
    const emphasisReset = resolveEffectiveRunFormatting(
      makeMockRPr([
        { tag: 'w:rStyle', attrs: { 'w:val': 'Emphasis' } },
        { tag: 'w:i', attrs: { 'w:val': '0' } },
      ]),
      mockStylesMap,
      'Normal'
    );
    assert.equal(emphasisReset.isItalic, false, 'Explicit w:i val="0" must override character style Emphasis');

    console.log('  -> Passed: DOCX style-inherited italicization and w:i val="0" overrides verified.');

    console.log('\nAll 15 test suites passed successfully!');
  } finally {
    await server.close();
  }
}

runTests().catch((err) => {
  console.error('Test run failed:', err);
  process.exit(1);
});
