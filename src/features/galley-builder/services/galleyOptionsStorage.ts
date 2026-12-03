import { GalleyDisplayOptions } from '../../../shared/types/galleyTypes';

export const DEFAULT_GALLEY_OPTIONS: GalleyDisplayOptions = {
  showTitleInBody: true,
  showAuthorsInBody: true,
  showAbstractInBody: true,
  textAlign: 'left',
  fontFamily: 'serif',
  lineHeight: 'comfortable',
  headingNumbering: 'none',
  headingTransform: 'none',
  footnoteStyle: 'bottom-endnotes',
  abstractStyle: 'standard',
  abstractCardColor: '#3b82f6',
  containerWidth: 'standard',
};

export const STORAGE_KEY_GALLEY_OPTIONS = 'galley_display_options';

/**
 * Returns default galley display options, using the scraped journal theme font
 * when a journal template has been successfully scraped.
 */
export function getDefaultGalleyOptions(hasScrapedTemplate = false): GalleyDisplayOptions {
  return {
    ...DEFAULT_GALLEY_OPTIONS,
    fontFamily: hasScrapedTemplate ? 'inherit' : DEFAULT_GALLEY_OPTIONS.fontFamily,
  };
}

/**
 * Loads persisted galley display options from localStorage, merging with defaults.
 */
export function loadSavedGalleyOptions(hasScrapedTemplate = false): GalleyDisplayOptions {
  const defaults = getDefaultGalleyOptions(hasScrapedTemplate);
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GALLEY_OPTIONS);
    if (!raw) {
      return defaults;
    }
    const parsed = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null) {
      const merged: GalleyDisplayOptions = {
        ...defaults,
        ...parsed,
      };
      if (!hasScrapedTemplate && merged.fontFamily === 'inherit') {
        merged.fontFamily = defaults.fontFamily;
      }
      return merged;
    }
  } catch (err) {
    console.warn('Failed to load saved galley display options from localStorage:', err);
  }
  return defaults;
}

/**
 * Persists galley display options into localStorage.
 */
export function saveGalleyOptions(options: GalleyDisplayOptions): void {
  try {
    localStorage.setItem(STORAGE_KEY_GALLEY_OPTIONS, JSON.stringify(options));
  } catch (err) {
    console.warn('Failed to save galley display options to localStorage:', err);
  }
}
