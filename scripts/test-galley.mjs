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

    console.log('\nAll 7 test suites passed successfully!');
  } finally {
    await server.close();
  }
}

runTests().catch((err) => {
  console.error('Test run failed:', err);
  process.exit(1);
});
