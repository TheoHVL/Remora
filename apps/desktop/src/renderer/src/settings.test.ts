import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, parseSettings, resolveLanguage } from './settings.js';

describe('parseSettings', () => {
  it('uses the defaults when nothing was saved', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it('reads valid settings', () => {
    expect(parseSettings('{"language":"fr","theme":"dark"}')).toEqual({
      language: 'fr',
      theme: 'dark',
    });
  });

  it('ignores corrupted data', () => {
    expect(parseSettings('{broken')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('"dark"')).toEqual(DEFAULT_SETTINGS);
  });

  it('replaces only the invalid fields by their default', () => {
    expect(parseSettings('{"language":"de","theme":"light"}')).toEqual({
      language: 'system',
      theme: 'light',
    });
  });
});

describe('resolveLanguage', () => {
  it('follows the system when asked to', () => {
    expect(resolveLanguage('system', 'fr-FR')).toBe('fr');
    expect(resolveLanguage('system', 'en-US')).toBe('en');
  });

  it('falls back to English for untranslated languages', () => {
    expect(resolveLanguage('system', 'de-DE')).toBe('en');
  });

  it('keeps an explicit choice whatever the system language', () => {
    expect(resolveLanguage('en', 'fr-FR')).toBe('en');
    expect(resolveLanguage('fr', 'en-US')).toBe('fr');
  });
});
