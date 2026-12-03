const BLOCKED_SCRIPT_PATTERN =
  /(analytics|gtag|gtm|matomo|piwik|plausible|umami|hotjar|doubleclick|googlesyndication|usagestats)/i;

const TRUSTED_LIBRARY_CDN_HOSTS = new Set([
  'ajax.googleapis.com',
  'code.jquery.com',
  'cdnjs.cloudflare.com',
  'cdn.jsdelivr.net',
  'unpkg.com',
  'stackpath.bootstrapcdn.com',
  'maxcdn.bootstrapcdn.com',
]);

const ALLOWED_CDN_LIBRARY_PATTERN = /(jquery|popper|bootstrap|mathjax|katex)/i;

/**
 * Converts relative asset, navigation, and citation AJAX URLs in a scraped
 * journal document into absolute URLs, and sets target="_parent" on site links
 * so they break out of OJS HTML galley iframes cleanly.
 */
export function convertRelativeUrlsToAbsolute(doc: Document, baseUrl: URL): void {
  // Fix <img src> and srcset
  doc.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src')?.trim();
    if (src && !isAbsoluteOrSpecialUrl(src)) {
      try {
        img.setAttribute('src', new URL(src, baseUrl.href).href);
      } catch {}
    }
    const srcset = img.getAttribute('srcset')?.trim();
    if (srcset) {
      const fixedSrcset = srcset
        .split(',')
        .map((part) => {
          const [url, size] = part.trim().split(/\s+/);
          if (url && !isAbsoluteOrSpecialUrl(url)) {
            try {
              return `${new URL(url, baseUrl.href).href} ${size || ''}`.trim();
            } catch {
              return part;
            }
          }
          return part;
        })
        .join(', ');
      img.setAttribute('srcset', fixedSrcset);
    }
  });

  // Fix <a href> and ensure non-fragment scraped journal links break out of OJS galley iframes
  doc.querySelectorAll('a[href]').forEach((a) => {
    let href = a.getAttribute('href')?.trim() || '';
    if (
      href &&
      !href.startsWith('#') &&
      !href.startsWith('http://') &&
      !href.startsWith('https://') &&
      !href.startsWith('mailto:') &&
      !href.startsWith('tel:') &&
      !href.startsWith('javascript:')
    ) {
      try {
        href = new URL(href, baseUrl.href).href;
        a.setAttribute('href', href);
      } catch {}
    }
    if ((href.startsWith('http://') || href.startsWith('https://')) && !a.getAttribute('target')) {
      a.setAttribute('target', '_parent');
    }
  });

  // Fix OJS citationStyleLanguage AJAX endpoints ([data-json-href])
  doc.querySelectorAll('[data-json-href]').forEach((el) => {
    const jsonHref = el.getAttribute('data-json-href')?.trim();
    if (jsonHref && !jsonHref.startsWith('http://') && !jsonHref.startsWith('https://')) {
      try {
        el.setAttribute('data-json-href', new URL(jsonHref, baseUrl.href).href);
      } catch {}
    }
  });

  // Fix <link href>
  doc.querySelectorAll('link[href]').forEach((link) => {
    const href = link.getAttribute('href')?.trim();
    if (href && !isAbsoluteOrSpecialUrl(href)) {
      try {
        link.setAttribute('href', new URL(href, baseUrl.href).href);
      } catch {}
    }
  });

  // Fix <source src>
  doc.querySelectorAll('source[src]').forEach((source) => {
    const src = source.getAttribute('src')?.trim();
    if (src && !isAbsoluteOrSpecialUrl(src)) {
      try {
        source.setAttribute('src', new URL(src, baseUrl.href).href);
      } catch {}
    }
  });
}

/**
 * Strips inline scripts, analytics/tracking scripts, and untrusted third-party
 * scripts while preserving same-origin journal UI scripts (such as Bootstrap,
 * jQuery, HealthSciences main.js, and OJS articleCitation.js) so interactive
 * widgets like "More Citation Formats", author toggles, and nav menus work.
 */
export function sanitizeJournalScripts(doc: Document, baseUrl: URL): void {
  doc.querySelectorAll('script').forEach((script) => {
    const rawSrc = script.getAttribute('src')?.trim();
    if (!rawSrc) {
      script.remove();
      return;
    }

    const resolvedHref = resolveAllowedScriptUrl(rawSrc, baseUrl);
    if (!resolvedHref) {
      script.remove();
      return;
    }

    script.setAttribute('src', resolvedHref);
    if (script.textContent?.trim()) {
      script.textContent = '';
    }
  });
}

/**
 * Resolves and validates whether an external script URL should be kept for
 * journal UI interactivity. Exported for unit testing.
 */
export function resolveAllowedScriptUrl(rawSrc: string, baseUrl: URL): string | null {
  try {
    const resolvedUrl = new URL(rawSrc, baseUrl.href);
    const isHttp = resolvedUrl.protocol === 'http:' || resolvedUrl.protocol === 'https:';
    if (!isHttp) return null;

    const pathAndQuery = `${resolvedUrl.pathname}${resolvedUrl.search}`;
    if (BLOCKED_SCRIPT_PATTERN.test(pathAndQuery)) {
      return null;
    }

    const isSameOrigin = resolvedUrl.origin === baseUrl.origin;
    const isTrustedUiCdn =
      TRUSTED_LIBRARY_CDN_HOSTS.has(resolvedUrl.hostname) &&
      ALLOWED_CDN_LIBRARY_PATTERN.test(resolvedUrl.pathname);

    if (!isSameOrigin && !isTrustedUiCdn) {
      return null;
    }

    return resolvedUrl.href;
  } catch {
    return null;
  }
}

function isAbsoluteOrSpecialUrl(url: string): boolean {
  return url.startsWith('data:') || url.startsWith('http://') || url.startsWith('https://');
}
