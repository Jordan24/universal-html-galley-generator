import { GalleyDisplayOptions } from '../../../shared/types/galleyTypes';

export const DEFAULT_GALLEY_OPTIONS: GalleyDisplayOptions = {
  showTitleInBody: true,
  showAuthorsInBody: true,
  showAbstractInBody: true,
  textAlign: 'justify',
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
 * Loads persisted galley display options from localStorage, merging with defaults.
 */
export function loadSavedGalleyOptions(): GalleyDisplayOptions {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GALLEY_OPTIONS);
    if (!raw) {
      return { ...DEFAULT_GALLEY_OPTIONS };
    }
    const parsed = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null) {
      return {
        ...DEFAULT_GALLEY_OPTIONS,
        ...parsed,
      };
    }
  } catch (err) {
    console.warn('Failed to load saved galley display options from localStorage:', err);
  }
  return { ...DEFAULT_GALLEY_OPTIONS };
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
