import { GalleyDisplayOptions } from '../../../shared/types/galleyTypes';

/**
 * Generates the embedded stylesheet injected into assembled HTML galleys.
 * Includes full-width body resets to override host CMS/OJS htmlArticleGalley
 * default.css width caps (e.g. max-width: 768px / 600px), link & table rules,
 * footnote popover/endnote styles, ORCID icon sizing, and mobile responsiveness.
 */
export function buildGalleyStyleBlock(options?: GalleyDisplayOptions): string {
  const popoverCss = options?.footnoteStyle === 'popover'
    ? `
      .footnote-ref[data-popover]:hover::after {
        content: attr(data-popover);
        position: absolute;
        bottom: 135%;
        left: 50%;
        transform: translateX(-50%);
        background: #0f172a;
        color: #ffffff;
        padding: 0.6rem 0.85rem;
        border-radius: 6px;
        font-size: 0.825rem;
        line-height: 1.45;
        font-weight: 400;
        width: 260px;
        max-width: 80vw;
        word-wrap: break-word;
        white-space: normal;
        text-align: left;
        z-index: 1000;
        box-shadow: 0 10px 25px rgba(0, 0, 0, 0.3);
        pointer-events: none;
      }
      .footnote-ref[data-popover]:hover::before {
        content: '';
        position: absolute;
        bottom: 115%;
        left: 50%;
        transform: translateX(-50%);
        border-width: 6px 6px 0 6px;
        border-style: solid;
        border-color: #0f172a transparent transparent transparent;
        z-index: 1001;
        pointer-events: none;
      }
      .footnotes { display: none; }
      `
    : '';

  return `
    <style id="galley-popover-styles">
      /* Override OJS htmlArticleGalley default.css body max-width constraints */
      html, body { max-width: 100% !important; }
      @media (min-width: 992px) {
        html body { max-width: 100% !important; margin: 0 auto; }
      }
      @media (min-width: 768px) and (max-width: 991px) {
        html body { max-width: 100% !important; margin: 0 auto; }
      }
      @media (max-width: 767px) {
        html body { max-width: 100% !important; padding-left: 0; padding-right: 0; }
      }
      #articleMain, .galley-article-body { max-width: 100%; overflow-wrap: break-word; word-wrap: break-word; }
      a { overflow-wrap: break-word; }
      .galley-article-body a:not(.orcidImage), .modal-body a { text-decoration: underline; text-underline-offset: 2px; }
      .article-details-bio-toggle:focus-visible { outline: 2px solid #00265a; outline-offset: 2px; }
      .galley-article-body img { max-width: 100%; height: auto; }
      .galley-table-wrapper, .table-wrapper { margin: 1.5rem 0; max-width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; }
      .article-details-license img { width: auto; height: auto; max-width: 100%; min-height: 0; margin: 0 auto 0 0; display: inline-block; }
      .article-details-license p { font-size: 0.9rem; }
      .footnote-ref { position: relative; display: inline-block; cursor: pointer; }
      :where(.footnote-ref a) { color: #2563eb; }
      .galley-article-body .footnote-ref a, .footnote-ref a { text-decoration: none; font-weight: 700; padding: 0 3px; }
      ${popoverCss}
      .footnotes { margin-top: 3.5rem; padding-top: 1.5rem; border-top: 2px solid #e2e8f0; font-family: inherit; }
      .footnotes-title { font-size: 1.15rem; margin-bottom: 1rem; }
      .footnotes-list { list-style: none; padding-left: 0; margin: 0; }
      .galley-footnote-item { margin-bottom: 0.75rem; font-size: 0.925rem; }
      .galley-footnote-item:target { background: #eff6ff; padding: 0.25rem 0.5rem; border-radius: 4px; outline: 2px solid #3b82f6; }
      :where(.footnote-backref) { color: #2563eb; }
      .galley-article-body .footnote-backref, .footnote-backref { text-decoration: none; margin-right: 0.35rem; font-weight: 700; }
      .galley-article-body i, .galley-article-body em, .modal-body i, .modal-body em { font-style: italic; }
      .modal-body b, .modal-body strong { font-weight: 700; }
      .modal-body u { text-decoration: underline; text-underline-offset: 2px; }
      :where(.orcidImage) { display: inline-flex; align-items: center; margin-left: 0.3em; vertical-align: middle; text-decoration: none; }
      :where(.orcid_icon) { width: 1.15em; height: 1.15em; vertical-align: middle; display: inline-block; }
      @media (max-width: 640px) {
        .galley-container { padding: 1.5rem 1rem !important; }
        .galley-default-header { padding: 1rem 1rem !important; }
        .galley-default-footer { padding: 1.5rem 1rem !important; }
        .galley-article-title, .galley-heading, .galley-paragraph, .galley-article-authors, .galley-footnote-item { overflow-wrap: break-word; word-break: break-word; }
        .galley-article-title { font-size: 1.5rem !important; }
        .galley-article-authors { font-size: 0.95rem !important; margin-bottom: 1.25rem !important; }
        .galley-article-abstract { padding: 1rem 1.15rem !important; margin-bottom: 1.5rem !important; }
        .galley-article-keywords { margin-bottom: 1.5rem !important; }
        .galley-blockquote { margin: 1.25rem 0.75rem !important; }
        .galley-figure { margin: 1.5rem 0 !important; }
        .galley-figure-img { max-width: 100% !important; min-width: 0 !important; height: auto !important; }
        .galley-section { margin-bottom: 1.25rem !important; }
        .galley-heading { font-size: 1.25rem !important; margin-top: 1.5rem !important; }
        .galley-keywords-heading { font-size: large !important; margin-top: 0 !important; }
        .galley-paragraph { font-size: 1rem !important; }
        .footnotes { margin-top: 2rem !important; }
      }
    </style>
  `;
}
