const en = {
  'status.online': 'Connected',
  'status.offline': 'Offline',

  'host.title': 'Allow remote access',
  'host.hint': 'Give these details to the person who will help you.',
  'host.idLabel': 'Your ID',
  'host.passwordLabel': 'Password',
  'host.newPassword': 'New',

  'viewer.title': 'Control a remote device',
  'viewer.idLabel': 'Remote device ID',
  'viewer.passwordLabel': 'Password',
  'viewer.nameLabel': 'Your name (shown to the other person)',
  'viewer.connect': 'Connect',
  'viewer.cancel': 'Cancel',
  'viewer.waiting': 'Waiting for the other person to accept…',
  'viewer.invalid-id': 'The ID must contain 9 digits.',
  'viewer.missing-password': 'Enter the password of the remote device.',
  'viewer.missing-name': 'Enter your name.',
  'viewer.connected': 'Connected to {id}',
  'viewer.waitingScreen': 'Waiting for the remote screen…',
  'viewer.screenUnavailable': 'The remote screen could not be shared. The session was ended.',
  'viewer.disconnect': 'Disconnect',
  'viewer.showPassword': 'Show password',
  'viewer.hidePassword': 'Hide password',

  'reject.unknown-device': 'No device with this ID is online.',
  'reject.wrong-password': 'Wrong password.',
  'reject.busy': 'This device is busy (session or request in progress).',
  'reject.declined': 'The request was declined.',
  'reject.timeout': 'The other person did not answer.',
  'reject.rate-limited': 'Too many attempts. Try again in a minute.',
  'reject.host-disconnected': 'The device went offline.',

  'consent.title': 'Remote control request',
  'consent.text': '{name} wants to see and control your screen.',
  'consent.warning': 'Only accept if you are expecting this person.',
  'consent.countdown': 'Automatically declined in {seconds} s',
  'consent.decline': 'Decline',
  'consent.accept': 'Accept',

  'session.hostBanner': 'Your screen is shared with {name}',
  'session.choosingScreen': 'Choose the screen to share in the system window…',
  'session.end': 'End session',
  'control.allowed': '🖱️ Control allowed',
  'control.viewOnly': '👁️ View only',

  'toolbar.stats': 'Connection diagnostics',
  'toolbar.fullscreen': 'Full screen (Ctrl+Alt+Enter)',
  'toolbar.exitFullscreen': 'Exit full screen (Ctrl+Alt+Enter)',
};

/** Every language must define exactly the same keys as English (checked by TypeScript). */
const fr: Record<keyof typeof en, string> = {
  'status.online': 'Connecté',
  'status.offline': 'Hors ligne',

  'host.title': "Autoriser l'accès à ce poste",
  'host.hint': 'Communiquez ces informations à la personne qui doit vous aider.',
  'host.idLabel': 'Votre ID',
  'host.passwordLabel': 'Mot de passe',
  'host.newPassword': 'Nouveau',

  'viewer.title': 'Contrôler un poste distant',
  'viewer.idLabel': 'ID du poste distant',
  'viewer.passwordLabel': 'Mot de passe',
  'viewer.nameLabel': "Votre nom (affiché à l'autre personne)",
  'viewer.connect': 'Se connecter',
  'viewer.cancel': 'Annuler',
  'viewer.waiting': "En attente de l'accord de l'autre personne…",
  'viewer.invalid-id': "L'ID doit contenir 9 chiffres.",
  'viewer.missing-password': 'Saisissez le mot de passe du poste distant.',
  'viewer.missing-name': 'Saisissez votre nom.',
  'viewer.connected': 'Connecté à {id}',
  'viewer.waitingScreen': "En attente de l'écran distant…",
  'viewer.screenUnavailable': "L'écran distant n'a pas pu être partagé. La session a été fermée.",
  'viewer.disconnect': 'Déconnecter',
  'viewer.showPassword': 'Afficher le mot de passe',
  'viewer.hidePassword': 'Masquer le mot de passe',

  'reject.unknown-device': 'Aucun poste en ligne avec cet ID.',
  'reject.wrong-password': 'Mot de passe incorrect.',
  'reject.busy': 'Ce poste est occupé (session ou demande en cours).',
  'reject.declined': 'La demande a été refusée.',
  'reject.timeout': "L'autre personne n'a pas répondu.",
  'reject.rate-limited': 'Trop de tentatives. Réessayez dans une minute.',
  'reject.host-disconnected': "Le poste s'est déconnecté.",

  'consent.title': 'Demande de prise en main',
  'consent.text': '{name} souhaite voir et contrôler votre écran.',
  'consent.warning': "N'acceptez que si vous attendez cette personne.",
  'consent.countdown': 'Refus automatique dans {seconds} s',
  'consent.decline': 'Refuser',
  'consent.accept': 'Accepter',

  'session.hostBanner': 'Votre écran est partagé avec {name}',
  'session.choosingScreen': "Choisissez l'écran à partager dans la fenêtre du système…",
  'session.end': 'Terminer la session',
  'control.allowed': '🖱️ Contrôle autorisé',
  'control.viewOnly': '👁️ Affichage seul',

  'toolbar.stats': 'Diagnostic de la connexion',
  'toolbar.fullscreen': 'Plein écran (Ctrl+Alt+Entrée)',
  'toolbar.exitFullscreen': 'Quitter le plein écran (Ctrl+Alt+Entrée)',
};

export type TranslationKey = keyof typeof en;

const languages = { en, fr };
type Language = keyof typeof languages;

/** French if the system is in French, English otherwise. */
export const language: Language = navigator.language.startsWith('fr') ? 'fr' : 'en';

/** Translated text; `{name}`-style placeholders are replaced by `params`. */
export function t(key: TranslationKey, params: Record<string, string> = {}): string {
  let text = languages[language][key];
  for (const [name, value] of Object.entries(params)) {
    text = text.replaceAll(`{${name}}`, value);
  }
  return text;
}

function isTranslationKey(key: string): key is TranslationKey {
  return key in en;
}

/** Fills every element that has a `data-i18n="key"` attribute with its translation. */
export function translatePage(): void {
  document.documentElement.lang = language;
  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    const key = element.dataset.i18n;
    if (key && isTranslationKey(key)) element.textContent = t(key);
  }
  // Icon-only buttons: the text goes to the tooltip and to screen readers.
  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n-title]')) {
    const key = element.dataset.i18nTitle;
    if (key && isTranslationKey(key)) {
      element.title = t(key);
      element.setAttribute('aria-label', t(key));
    }
  }
}
