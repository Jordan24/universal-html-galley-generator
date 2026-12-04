import { ParsedPaper, ParsedFigure, ScrapedTemplate, GalleyDisplayOptions, AuthorMetadata } from '../../../shared/types/galleyTypes';
import { renderBidirectionalFootnoteListHtml } from './footnoteAnchors';
import { GALLEY_BODY_PLACEHOLDER } from '../../journal-scraper/services/domSanitizer';
import { stripTags, escapeHtml } from '../../../shared/utils/stringUtils';
import { toRomanNumeral, generateDefaultHeader, generateDefaultFooter, hexToRgba } from './defaultSkinTemplates';
import { injectOrcidLinksIntoHtml, renderBodyAuthorsHtml } from './orcidInjector';
import { enrichAuthorsWithPaperBios } from './authorBioExtractor';
import { injectAuthorBiosIntoHtml } from './authorBioInjector';
import { buildGalleyStyleBlock } from './galleyStyles';

export function assembleGalleyHtml(
  paper: ParsedPaper,
  template: ScrapedTemplate | null,
  options?: GalleyDisplayOptions,
  authorMetadata?: AuthorMetadata[]
): string {
  const baseAuthors = authorMetadata && authorMetadata.length > 0 ? authorMetadata : template?.authors;
  const effectiveAuthors = enrichAuthorsWithPaperBios(baseAuthors, paper);
  const paperTitle = paper.title || 'Academic Galley Article';
  const showTitle = options?.showTitleInBody ?? true;
  const showAuthors = options?.showAuthorsInBody ?? true;
  const showAbstract = options?.showAbstractInBody ?? true;
  const textAlignStyle = options?.textAlign === 'justify' ? 'text-align: justify;' : 'text-align: left;';
  const lineSpacing = options?.lineHeight === 'compact' ? '1.5' : options?.lineHeight === 'loose' ? '2.0' : '1.75';
  const effectiveFontFamily = options?.fontFamily ?? (template && !template.isScrapeFallback ? 'inherit' : 'serif');
  const fontCss = effectiveFontFamily === 'sans-serif'
    ? "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
    : effectiveFontFamily === 'inherit'
    ? 'inherit'
    : "'Merriweather', 'Lora', Georgia, serif";
  const containerMaxWidth = options?.containerWidth === 'narrow' ? '700px' : options?.containerWidth === 'wide' ? '1000px' : '860px';
  const headingTransformCss = options?.headingTransform === 'uppercase' ? 'text-transform: uppercase; letter-spacing: 0.05em;' : '';

  const titleHtml = showTitle && paper.title
    ? `<h1 class="galley-article-title" style="font-size: 2rem; font-weight: 700; line-height: 1.3; margin-bottom: 0.75rem; ${headingTransformCss}">${paper.title}</h1>`
    : '';

  const authorsHtml = showAuthors && paper.authors && paper.authors.length > 0
    ? `<div class="galley-article-authors" style="font-size: 1.05rem; opacity: 0.85; margin-bottom: 1.75rem; font-weight: 500;">
        ${renderBodyAuthorsHtml(paper.authors, effectiveAuthors)}
      </div>`
    : '';

  const cardColor = options?.abstractCardColor || '#3b82f6';
  const abstractCardStyle = options?.abstractStyle === 'card'
    ? `background: ${hexToRgba(cardColor, 0.06)}; border-left: 4px solid ${cardColor}; padding: 1.25rem 1.5rem; border-radius: 8px; margin-bottom: 2rem;`
    : 'margin-bottom: 2rem;';

  let effectiveAbstract = paper.abstract || '';
  let effectiveKeywords = paper.keywords?.trim() || '';

  // Fallback: split legacy inline "<strong>Keywords:</strong> ..." appended to abstract
  if (!effectiveKeywords && effectiveAbstract) {
    const inlineKwMatch = effectiveAbstract.match(
      /(?:<br\s*\/?>\s*)+<(?:strong|b)>\s*key[\s-]*words\s*:?\s*<\/(?:strong|b)>\s*:?\s*([\s\S]+)$/i
    );
    if (inlineKwMatch) {
      effectiveAbstract = effectiveAbstract.slice(0, inlineKwMatch.index).trim();
      effectiveKeywords = inlineKwMatch[1].trim();
    }
  }

  const abstractHtml = showAbstract && effectiveAbstract
    ? `<div class="galley-article-abstract" style="${abstractCardStyle}">
        <h2 class="galley-heading" style="font-size: 1.3rem; font-weight: 700; margin-top: 0; margin-bottom: 0.75rem; ${headingTransformCss}">Abstract</h2>
        <p class="galley-paragraph" style="font-size: 1.05rem; line-height: ${lineSpacing}; margin-bottom: 0; ${textAlignStyle}">${effectiveAbstract}</p>
      </div>`
    : '';

  const keywordsHtml = showAbstract && effectiveKeywords
    ? `<div class="galley-article-keywords" style="margin-bottom: 2rem;">
        <h2 class="galley-heading galley-keywords-heading" style="font-size: large; font-weight: 700; margin-top: 0; margin-bottom: 0.75rem; ${headingTransformCss}">Keywords</h2>
        <p class="galley-paragraph" style="font-size: 1.05rem; line-height: ${lineSpacing}; margin-bottom: 0; ${textAlignStyle}">${effectiveKeywords}</p>
      </div>`
    : '';

  const hasHeaderContent = Boolean(titleHtml || authorsHtml || abstractHtml || keywordsHtml);
  const articleHeaderMarkup = hasHeaderContent
    ? `<header class="galley-article-header" style="margin-bottom: 2rem;">
        ${titleHtml}
        ${authorsHtml}
        ${abstractHtml}
        ${keywordsHtml}
      </header>`
    : '';

  // 1. Build Article Body HTML
  let articleBodyHtml = `
    <article class="galley-article-body" style="font-family: ${fontCss}; color: inherit;">
      ${articleHeaderMarkup}
  `;

  // Track placed figures and index figures with explicit inline positions (e.g. DOCX manuscripts)
  const placedFigureIds = new Set<string>();
  const figureById = new Map<string, ParsedFigure>(paper.figures.map((fig) => [fig.id, fig]));
  const anchoredFigureIds = new Set<string>();
  paper.sections.forEach((sec) => {
    sec.paragraphs.forEach((p) => {
      if (typeof p !== 'string' && p.figureId && figureById.has(p.figureId)) {
        anchoredFigureIds.add(p.figureId);
      }
    });
  });

  const renderFigureHtml = (fig: ParsedFigure) => {
    const urls: string[] = fig.dataUrls && fig.dataUrls.length > 0 ? fig.dataUrls : [fig.dataUrl];
    const isMultiImage = urls.length > 1;

    const imagesHtml = urls.map((url, idx) => `
      <img src="${url}" alt="${escapeHtml(stripTags(fig.altText || fig.caption) + (isMultiImage ? ` (Part ${idx + 1})` : ''))}" class="galley-figure-img" style="${
        isMultiImage
          ? 'max-width: 48%; min-width: 240px; height: auto; border-radius: 0; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08); flex: 1;'
          : 'max-width: 100%; height: auto; border-radius: 0; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);'
      }" />
    `).join('\n');

    return `
      <figure id="${fig.id}" class="galley-figure" style="margin: 2rem 0; text-align: center;">
        <div class="galley-figure-group" style="display: flex; gap: 1rem; justify-content: center; align-items: center; flex-wrap: wrap;">
          ${imagesHtml}
        </div>
        <figcaption class="galley-figure-caption" style="margin-top: 0.75rem; font-size: 0.9rem; color: #475569;">
          ${fig.caption}
        </figcaption>
      </figure>
    `;
  };

  paper.sections.forEach((sec, idx) => {
    articleBodyHtml += `<section class="galley-section" style="margin-bottom: 1.75rem;">`;
    if (sec.heading) {
      let formattedHeading = sec.heading;
      const numPrefix = options?.headingNumbering === 'decimal'
        ? `${idx + 1}. `
        : options?.headingNumbering === 'roman'
        ? `${toRomanNumeral(idx + 1)}. `
        : '';

      // Check if heading already starts with a number
      if (numPrefix && !/^\d+\.|\b[I|V|X]+\./i.test(sec.heading)) {
        formattedHeading = `${numPrefix}${sec.heading}`;
      }

      articleBodyHtml += `<h2 class="galley-heading" style="font-size: 1.4rem; font-weight: 700; margin-top: 2rem; margin-bottom: 0.85rem; ${headingTransformCss}">${formattedHeading}</h2>`;
    }
    sec.paragraphs.forEach((p) => {
      if (typeof p !== 'string' && p.figureId) {
        const anchoredFig = figureById.get(p.figureId);
        if (anchoredFig && !placedFigureIds.has(anchoredFig.id)) {
          articleBodyHtml += renderFigureHtml(anchoredFig);
          placedFigureIds.add(anchoredFig.id);
        }
        return;
      }

      const pText = typeof p === 'string' ? p : p.text;
      const isBlockQuote = typeof p === 'string' ? false : Boolean(p.isBlockQuote);
      const innerHtml = pText;

      if (isBlockQuote) {
        articleBodyHtml += `
          <blockquote class="galley-blockquote" style="margin: 1.75rem 2.5rem; padding: 0; border: none; color: inherit;">
            <p class="galley-paragraph" style="font-size: 1.025rem; line-height: ${lineSpacing}; margin: 0; ${textAlignStyle}">${innerHtml}</p>
          </blockquote>
        `;
      } else {
        articleBodyHtml += `<p class="galley-paragraph" style="font-size: 1.05rem; line-height: ${lineSpacing}; margin-bottom: 1.25rem; ${textAlignStyle}">${innerHtml}</p>`;
      }

      // Check if any unanchored, unplaced figure (e.g. from PDF) is referenced in this paragraph
      paper.figures.forEach((fig) => {
        if (!placedFigureIds.has(fig.id) && !anchoredFigureIds.has(fig.id)) {
          const figNum = fig.id.replace('fig-', '');
          const figRegex = new RegExp(`\\bfig(ure)?\\.?\\s*${figNum}\\b`, 'i');
          if (figRegex.test(pText)) {
            articleBodyHtml += renderFigureHtml(fig);
            placedFigureIds.add(fig.id);
          }
        }
      });
    });
    articleBodyHtml += `</section>`;
  });

  // Append remaining unplaced figures
  const unplacedFigures = paper.figures.filter(f => !placedFigureIds.has(f.id));
  if (unplacedFigures.length > 0) {
    articleBodyHtml += `<section class="galley-figures-gallery" style="margin-top: 2.5rem; margin-bottom: 2rem;">`;
    unplacedFigures.forEach((fig) => {
      articleBodyHtml += renderFigureHtml(fig);
    });
    articleBodyHtml += `</section>`;
  }

  // Attach Footnotes (Endnotes or Popovers)
  articleBodyHtml += renderBidirectionalFootnoteListHtml(paper.footnotes);
  articleBodyHtml += `</article>`;

  // Enrich any footnote superscript links with data-popover attribute if missing or outdated
  if (paper.footnotes && paper.footnotes.length > 0) {
    paper.footnotes.forEach((fn) => {
      const plainText = stripTags(fn.text || '').trim();
      const popoverText = escapeHtml(plainText || `Footnote ${fn.label}`);
      const targetRegex = new RegExp(`(<sup\\b[^>]*\\bid=["']${fn.refAnchorId}["'][^>]*>)`, 'g');
      articleBodyHtml = articleBodyHtml.replace(targetRegex, (fullSupTag) => {
        // Strip any title attribute to prevent native browser tooltip double-popup
        let updated = fullSupTag.replace(/\s*title=["'][^"']*["']/g, '');
        if (/data-popover=["'][^"']*["']/.test(updated)) {
          updated = updated.replace(/data-popover=["'][^"']*["']/, `data-popover="${popoverText}"`);
        } else {
          updated = updated.replace('<sup', `<sup data-popover="${popoverText}"`);
        }
        return updated;
      });
    });
  }

  const galleyStyleBlock = buildGalleyStyleBlock(options);

  // 2. If full scraped page template is available, inject paper body into original website DOM
  if (template?.fullPageWrapperHtml && template.fullPageWrapperHtml.includes(GALLEY_BODY_PLACEHOLDER)) {
    let fullHtml = template.fullPageWrapperHtml.replace(GALLEY_BODY_PLACEHOLDER, articleBodyHtml);
    if (!fullHtml.includes('<meta name="viewport"')) {
      fullHtml = fullHtml.replace('<head>', '<head>\n    <meta name="viewport" content="width=device-width, initial-scale=1.0">');
    }
    if (fullHtml.includes('</head>')) {
      fullHtml = fullHtml.replace('</head>', `${galleyStyleBlock}\n</head>`);
    } else {
      fullHtml = `${galleyStyleBlock}\n${fullHtml}`;
    }
    const withOrcids = injectOrcidLinksIntoHtml(fullHtml, effectiveAuthors);
    return injectAuthorBiosIntoHtml(withOrcids, effectiveAuthors);
  }

  // 3. Fallback: Wrap paper body in clean header/footer template skin
  const headerMarkup = template?.headerHtml || generateDefaultHeader(template?.targetUrl);
  const footerMarkup = template?.footerHtml || generateDefaultFooter(template?.targetUrl);

  const cssLinkTags = template?.stylesheets && template.stylesheets.length > 0
    ? template.stylesheets.map((href) => `<link rel="stylesheet" href="${escapeHtml(href)}">`).join('\n    ')
    : '';

  const inlineStyleTags = template?.inlineStyles && template.inlineStyles.length > 0
    ? template.inlineStyles.map((css) => `<style>${css}</style>`).join('\n    ')
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(paperTitle)}</title>
    ${cssLinkTags}
    ${inlineStyleTags}
    <style>
      body { margin: 0; padding: 0; font-family: ${fontCss}; line-height: ${lineSpacing}; color: #1e293b; background: #ffffff; overflow-x: hidden; }
      .galley-container { max-width: ${containerMaxWidth}; margin: 0 auto; padding: 3rem 1.5rem; }
      .galley-article-body a { color: #2563eb; text-decoration: underline; text-underline-offset: 2px; word-break: break-word; transition: color 0.15s ease; }
      .galley-article-body a:hover { color: #1d4ed8; text-decoration-color: #1d4ed8; }
      .galley-blockquote { margin: 1.75rem 2.5rem; padding: 0; border: none; color: inherit; }
      .galley-figure { margin: 2rem 0; text-align: center; }
      .galley-figure-group { display: flex; gap: 1rem; justify-content: center; align-items: center; flex-wrap: wrap; }
      .galley-figure-img { max-width: 100%; height: auto; border-radius: 0; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08); display: inline-block; }
      .galley-figure-caption { margin-top: 0.75rem; font-size: 0.9rem; color: #475569; }
    </style>
    ${galleyStyleBlock}
</head>
<body>
${headerMarkup}
<main class="galley-container">
  ${articleBodyHtml}
</main>
${footerMarkup}
</body>
</html>`;
}

