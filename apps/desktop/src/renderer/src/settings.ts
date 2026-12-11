/**
 * User preferences, kept between two launches of the app (saved by main.ts).
 * No DOM here: these functions are pure, so they can be unit tested.
 */

export const LANGUAGE_CHOICES = ['system', 'fr', 'en'] as const;
export const THEME_CHOICES = ['system', 'light', 'dark'] as const;

/** `system`: follow the operating system's setting. */
export type LanguageChoice = (typeof LANGUAGE_CHOICES)[number];
export type ThemeChoice = (typeof THEME_CHOICES)[number];
/** A language the interface is really translated into. */
export type Language = Exclude<LanguageChoice, 'system'>;

export interface Settings {
  language: LanguageChoice;
  theme: ThemeChoice;
  /** Signaling server chosen by the user, or '' for the default one (set at build time). */
  serverUrl: string;
}

export const DEFAULT_SETTINGS: Settings = { language: 'system', theme: 'system', serverUrl: '' };

/** A real server address is far shorter: anything longer is a mistake. */
const MAX_SERVER_URL_LENGTH = 200;

/** Whether `value` is one of `choices` (and narrows its type if so). */
export function isOneOf<T extends string>(choices: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (choices as readonly string[]).includes(value);
}

/**
 * Reads saved settings. Whatever was saved (nothing, broken JSON, an unknown value written
 * by another version of the app), the result is always valid: bad fields fall back to default.
 */
export function parseSettings(raw: string | null): Settings {
  let data: unknown = null;
  try {
    data = raw === null ? null : JSON.parse(raw);
  } catch {
    // Corrupted: the defaults are used.
  }
  if (typeof data !== 'object' || data === null) return { ...DEFAULT_SETTINGS };
  const { language, theme, serverUrl } = data as Record<string, unknown>;
  const url = typeof serverUrl === 'string' ? normalizeServerUrl(serverUrl) : null;
  return {
    language: isOneOf(LANGUAGE_CHOICES, language) ? language : DEFAULT_SETTINGS.language,
    theme: isOneOf(THEME_CHOICES, theme) ? theme : DEFAULT_SETTINGS.theme,
    serverUrl: url ?? DEFAULT_SETTINGS.serverUrl,
  };
}

/**
 * Checks a server address typed by the user. Returns it cleaned up, '' for "use the default
 * server", or `null` if it is not a valid WebSocket address.
 * Without a scheme, a local address gets ws:// ("192.168.1.9:8080" -> "ws://192.168.1.9:8080")
 * and a domain name gets wss://, since an Internet server is always behind HTTPS
 * ("remora.example.com" -> "wss://remora.example.com").
 */
export function normalizeServerUrl(input: string): string | null {
  const text = input.trim();
  if (text === '') return '';
  if (text.length > MAX_SERVER_URL_LENGTH) return null;

  let url: URL;
  try {
    url = new URL(text.includes('://') ? text : `ws://${text}`);
    if (!text.includes('://') && !isLocalHost(url.hostname)) url = new URL(`wss://${text}`);
  } catch {
    return null;
  }
  // Only WebSocket (ws: on a local network, wss: encrypted, over the Internet).
  if (url.protocol !== 'ws:' && url.protocol !== 'wss:') return null;
  // No login, query or fragment: nothing that could hide or leak information.
  if (url.username || url.password || url.search || url.hash) return null;
  return url.pathname === '/' ? url.origin : url.href;
}

/** The language to display: the user's choice, or the system's (French, otherwise English). */
export function resolveLanguage(choice: LanguageChoice, systemLanguage: string): Language {
  if (choice !== 'system') return choice;
  return systemLanguage.toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

/** localhost, an IP address or a ".local" name: a server on the local network. */
function isLocalHost(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || // IPv4
    hostname.startsWith('[') // IPv6, written [::1] in a URL
  );
}
