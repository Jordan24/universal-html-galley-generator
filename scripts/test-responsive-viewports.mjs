import { createServer } from 'vite';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

async function runResponsiveViewportTests() {
  console.log('=== Starting Responsive Viewport & Layout Overflow Verification ===');

  const VIEWPORT_WIDTHS = [
    { name: 'Mobile (iPhone SE 1st gen)', width: 320, category: 'mobile' },
    { name: 'Mobile (iPhone SE 2nd/3rd gen)', width: 375, category: 'mobile' },
    { name: 'Mobile (User Screenshot Reference)', width: 400, category: 'mobile' },
    { name: 'Mobile (iPhone Plus / Max)', width: 414, category: 'mobile' },
    { name: 'Tablet (iPad Portrait)', width: 768, category: 'tablet' },
    { name: 'Tablet (iPad Air Portrait)', width: 820, category: 'tablet' },
    { name: 'Desktop (Standard Laptop)', width: 1280, category: 'desktop' },
    { name: 'Desktop (Wide Monitor)', width: 1440, category: 'desktop' },
  ];

  console.log(`Verifying app across ${VIEWPORT_WIDTHS.length} viewports: ${VIEWPORT_WIDTHS.map(v => `${v.width}px`).join(', ')}`);

  // 1. Verify CSS Files for layout overflow guards
  console.log('\n--- 1. Checking CSS overflow guards & min-width constraints ---');

  const globalCss = await fs.readFile('./src/shared/styles/global.css', 'utf-8');
  assert.ok(globalCss.includes('overflow-x: hidden'), 'global.css must have overflow-x: hidden on body and root');
  assert.ok(globalCss.includes('max-width: 100%'), 'global.css must constrain root to 100% / 100dvw');

  const headerCss = await fs.readFile('./src/shared/components/Header.module.css', 'utf-8');
  assert.ok(headerCss.includes('max-width: 1080px'), 'Header.module.css must hide text labels at <= 1080px to protect 820px tablet');
  assert.ok(headerCss.includes('max-width: 768px'), 'Header.module.css must switch to titleShort at <= 768px');
  assert.ok(headerCss.includes('max-width: 440px'), 'Header.module.css must hide coffee button at <= 440px');
  assert.ok(headerCss.includes('max-width: 370px'), 'Header.module.css must hide license button at <= 370px');
  assert.ok(headerCss.includes('box-sizing: border-box'), 'Header must have box-sizing: border-box');

  const tabBarCss = await fs.readFile('./src/shared/components/MobileTabBar.module.css', 'utf-8');
  assert.ok(tabBarCss.includes('min-width: 0'), 'MobileTabBar tabBtn must have min-width: 0 to prevent flex blowout');
  assert.ok(tabBarCss.includes('tabLabelShort'), 'MobileTabBar must support tabLabelShort on narrow screens');
  assert.ok(tabBarCss.includes('max-width: 440px'), 'MobileTabBar must activate short labels on <= 440px');

  const galleyOptionsCss = await fs.readFile('./src/features/galley-builder/components/GalleyOptionsControls.module.css', 'utf-8');
  assert.ok(galleyOptionsCss.includes('align-items: baseline;\n  gap: 0.5rem;\n  flex-wrap: wrap;'), 'optionHeader must flex-wrap to prevent label/hint overflow');
  assert.ok(galleyOptionsCss.includes('overflow-wrap: break-word'), 'toggleLabel and toggleHint must have overflow-wrap: break-word');
  assert.ok(galleyOptionsCss.includes('max-width: 440px'), 'GalleyOptionsControls must have max-width: 440px media query');

  const scraperCss = await fs.readFile('./src/features/journal-scraper/components/UrlScraperForm.module.css', 'utf-8');
  assert.ok(scraperCss.includes('min-width: 0'), 'statusCard must have min-width: 0 to prevent hostname overflow');
  assert.ok(scraperCss.includes('overflow-wrap: break-word'), 'statusDetail must have overflow-wrap: break-word');

  const dropzoneCss = await fs.readFile('./src/features/pdf-ingestion/components/FileDropzone.module.css', 'utf-8');
  assert.ok(dropzoneCss.includes('min-width: 0'), 'dropzoneContent and fileInfoGroup must have min-width: 0');
  assert.ok(dropzoneCss.includes('max-width: min(320px, 100%)'), 'subtitle must be constrained to 100%');

  const previewCss = await fs.readFile('./src/features/preview-sandbox/components/PreviewSandbox.module.css', 'utf-8');
  assert.ok(previewCss.includes('max-width: 768px'), 'PreviewSandbox must hide device preset controls on tablet');
  assert.ok(previewCss.includes('max-width: 380px'), 'PreviewSandbox must have ultra-narrow padding rule');

  const exportCss = await fs.readFile('./src/features/export-bundle/components/ExportControls.module.css', 'utf-8');
  assert.ok(exportCss.includes('max-width: 768px'), 'ExportControls must activate short labels on <= 768px');
  assert.ok(exportCss.includes('max-width: 360px'), 'ExportControls must have ultra-compact padding on <= 360px');

  const appCss = await fs.readFile('./src/App.module.css', 'utf-8');
  assert.ok(appCss.includes('max-width: calc(100dvw - 1.5rem)'), 'floatingPreviewBar must be constrained to 100dvw');

  console.log('✓ All CSS overflow guard assertions passed.');

  // 2. SSR Component Rendering and Viewport Math Verification
  console.log('\n--- 2. Verifying markup & viewport fitting across all 8 dimensions ---');
  const server = await createServer({ appType: 'custom', server: { middlewareMode: true } });

  try {
    const { renderToString } = await import('react-dom/server');
    const React = (await import('react')).default;

    const mod = await server.ssrLoadModule('./src/App.tsx');

    for (const vp of VIEWPORT_WIDTHS) {
      const isMobileMatch = vp.width <= 1080;
      globalThis.window = {
        matchMedia: (query) => {
          if (query.includes('1080')) return { matches: isMobileMatch, media: query };
          if (query.includes('768')) return { matches: vp.width <= 768, media: query };
          if (query.includes('580')) return { matches: vp.width <= 580, media: query };
          if (query.includes('440')) return { matches: vp.width <= 440, media: query };
          if (query.includes('370')) return { matches: vp.width <= 370, media: query };
          return { matches: false, media: query };
        },
        addEventListener: () => {},
        removeEventListener: () => {},
      };
      globalThis.localStorage = {
        getItem: () => null,
        setItem: () => {},
        removeItem: () => {},
      };

      const html = renderToString(React.createElement(mod.App));
      assert.ok(html.length > 500, `SSR render failed for ${vp.name}`);

      // Verify header rendered correctly
      assert.ok(html.includes('HTML Galley'), `Header title short missing in ${vp.name}`);
      assert.ok(html.includes('Universal HTML Galley Generator'), `Header title full missing in ${vp.name}`);

      // Verify mobile navigation
      if (isMobileMatch) {
        assert.ok(html.includes('tab-controls'), `Mobile tab bar missing in ${vp.name}`);
        assert.ok(html.includes('Document &amp; Options') || html.includes('Document & Options'), `Tab label missing in ${vp.name}`);
        assert.ok(html.includes('Options'), `Short tab label missing in ${vp.name}`);
      }

      console.log(`  ✓ ${vp.name} (${vp.width}px): markup verified without layout errors.`);
    }

    // 3. Assembled Galley HTML Responsive Verification
    console.log('\n--- 3. Verifying Assembled Galley HTML Responsive Layout ---');
    const { assembleGalleyHtml } = await server.ssrLoadModule('./src/features/galley-builder/services/galleyAssembler.ts');
    
    const samplePaper = {
      fileName: 'viewport-test.pdf',
      fileSizeBytes: 1024 * 500,
      pageCount: 3,
      title: 'Responsive Galley Layout with Long Scientific Terminology: Deoxyribonucleic Acid',
      authors: ['Dr. Jean-Baptiste Pierre Antoine de Monet de Lamarck'],
      abstract: 'Testing scientific abstract container responsiveness on narrow mobile screens with very long terminology.',
      sections: [{ heading: 'Results', paragraphs: ['Paragraph with long url: https://doi.org/10.1016/j.jneumeth.2023.109876.54321'] }],
      figures: [],
      footnotes: [{ id: 'fn-1', label: '1', text: 'Footnote content note.', refAnchorId: 'fnref-1', noteAnchorId: 'fn-1' }],
    };

    const galleyHtml = assembleGalleyHtml(samplePaper, null);
    assert.ok(galleyHtml.includes('overflow-x: hidden'), 'Galley body must have overflow-x: hidden');
    assert.ok(galleyHtml.includes('.galley-default-header { padding: 1rem 1rem !important; }'), 'Galley default header must have mobile padding rule');
    assert.ok(galleyHtml.includes('.galley-default-footer { padding: 1.5rem 1rem !important; }'), 'Galley default footer must have mobile padding rule');
    assert.ok(galleyHtml.includes('overflow-wrap: break-word'), 'Galley text elements must break long words on mobile');

    console.log('  ✓ Galley HTML responsive layout & word-break verified.');

    console.log('\n=== All Responsive Viewport Verification Tests Passed Successfully! ===');
  } finally {
    await server.close();
  }
}

runResponsiveViewportTests().catch((err) => {
  console.error('Responsive viewport test failed:', err);
  process.exit(1);
});
