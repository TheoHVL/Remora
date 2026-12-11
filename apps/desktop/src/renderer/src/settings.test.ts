import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  normalizeServerUrl,
  parseSettings,
  resolveLanguage,
} from './settings.js';

describe('parseSettings', () => {
  it('uses the defaults when nothing was saved', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it('reads valid settings', () => {
    expect(
      parseSettings('{"language":"fr","theme":"dark","serverUrl":"wss://remora.example.com"}'),
    ).toEqual({ language: 'fr', theme: 'dark', serverUrl: 'wss://remora.example.com' });
  });

  it('falls back to the default server if the saved address is invalid', () => {
    expect(parseSettings('{"serverUrl":"https://evil.example.com"}').serverUrl).toBe('');
  });

  it('ignores corrupted data', () => {
    expect(parseSettings('{broken')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('"dark"')).toEqual(DEFAULT_SETTINGS);
  });

  it('replaces only the invalid fields by their default', () => {
    expect(parseSettings('{"language":"de","theme":"light"}')).toEqual({
      language: 'system',
      theme: 'light',
      serverUrl: '',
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

describe('normalizeServerUrl', () => {
  it('accepts WebSocket addresses and removes the trailing slash', () => {
    expect(normalizeServerUrl('wss://remora.example.com/')).toBe('wss://remora.example.com');
    expect(normalizeServerUrl(' ws://192.168.1.9:8080 ')).toBe('ws://192.168.1.9:8080');
  });

  it('adds ws:// to a local address given without a scheme', () => {
    expect(normalizeServerUrl('192.168.1.9:8080')).toBe('ws://192.168.1.9:8080');
    expect(normalizeServerUrl('localhost:8080')).toBe('ws://localhost:8080');
    expect(normalizeServerUrl('[::1]:8080')).toBe('ws://[::1]:8080');
    expect(normalizeServerUrl('pc-support.local:8080')).toBe('ws://pc-support.local:8080');
  });

  it('adds wss:// to a domain name given without a scheme', () => {
    expect(normalizeServerUrl('remora.example.com')).toBe('wss://remora.example.com');
  });

  it('keeps the scheme typed by the user', () => {
    expect(normalizeServerUrl('ws://remora.example.com:8080')).toBe('ws://remora.example.com:8080');
  });

  it('means "default server" when empty', () => {
    expect(normalizeServerUrl('   ')).toBe('');
  });

  it('rejects other protocols, logins, queries and nonsense', () => {
    expect(normalizeServerUrl('https://remora.example.com')).toBeNull();
    expect(normalizeServerUrl('wss://user:secret@remora.example.com')).toBeNull();
    expect(normalizeServerUrl('wss://remora.example.com/?token=abc')).toBeNull();
    expect(normalizeServerUrl('ws://exa mple')).toBeNull();
    expect(normalizeServerUrl(`wss://${'a'.repeat(300)}.com`)).toBeNull();
  });
});
