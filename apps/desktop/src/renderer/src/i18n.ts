import { resolveLanguage, type Language, type LanguageChoice } from './settings.js';

const en = {
  'status.online': 'Connected',
  'status.offline': 'Offline',

  'host.title': 'Someone is going to help you on this computer',
  'host.hint': 'Give them these two details. Nothing happens without your consent.',
  'host.idLabel': 'ID',
  'host.passwordLabel': 'Password',
  'host.newPassword': 'Change',

  'viewer.title': 'Help another computer',
  'viewer.idLabel': 'Remote computer ID',
  'viewer.passwordLabel': 'Password',
  'viewer.connect': 'Connect',
  'viewer.cancel': 'Cancel',
  'viewer.waiting': 'Waiting for the other person to accept…',
  'viewer.invalid-id': 'The ID must contain 9 digits.',
  'viewer.missing-password': 'Enter the password of the remote device.',
  'viewer.connected': 'Connected to {id}',
  'viewer.connectedNamed': 'Connected to {name} ({id})',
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
  'reject.login-required': 'Log in to your technician account first.',
  'login.hint': 'Your name is shown to the person you help, before they accept.',
  'login.username': 'Username',
  'login.password': 'Password',
  'login.submit': 'Log in',
  'login.checking': 'Logging in…',
  'login.logout': 'Log out',
  'login.offline': 'The server is offline. Try again once it is back.',
  'login.invalid': 'Wrong username or password.',
  'login.rate-limited': 'Too many failed attempts. Try again in 5 minutes.',
  'login.expired': 'Your login has expired. Log in again.',
  'login.unavailable': 'This server has no technician accounts.',

  'consent.title': 'Remote control request',
  'consent.text': '{name} wants to see and control your screen.',
  'consent.warning':
    'Technician verified by the Remora server. Only accept if you are expecting their help.',
  'consent.countdown': 'Automatically declined in {seconds} s',
  'consent.decline': 'Decline',
  'consent.accept': 'Accept',

  'session.hostBanner': 'Your screen is shared with {name}',
  'session.hostBannerAudio': 'Your screen and sound are shared with {name}',
  'session.choosingScreen': 'Choose the screen to share in the system window…',
  'session.end': 'End session',
  'session.emergencyHint': '({keys} to cut off immediately)',
  'session.emergencyStopped': 'Session cut off with {keys}.',
  'control.allowed': '🖱️ Control allowed',
  'control.viewOnly': '👁️ View only',
  'clipboard.shared': '📋 Clipboard shared',
  'clipboard.notShared': '📋 Clipboard not shared',

  'toolbar.stats': 'Connection diagnostics',
  'toolbar.mute': 'Mute the remote sound',
  'toolbar.unmute': 'Unmute the remote sound',
  'toolbar.volume': 'Volume',
  'toolbar.fullscreen': 'Full screen (Ctrl+Alt+Enter)',
  'toolbar.exitFullscreen': 'Exit full screen (Ctrl+Alt+Enter)',

  'settings.title': 'Settings',
  'settings.language': 'Language',
  'settings.languageSystem': 'System language',
  'settings.theme': 'Theme',
  'settings.themeSystem': 'System',
  'settings.themeLight': 'Light',
  'settings.themeDark': 'Dark',
  'settings.server': 'Server',
  'settings.serverHint':
    'E.g. remora.example.com or 192.168.1.9:8080. Leave empty to use the default server.',
  'settings.serverSave': 'Save',
  'settings.serverSaved': 'Saved.',
  'settings.serverInvalid': 'Invalid address (example: wss://remora.example.com).',
  'settings.serverBusy': 'End the current session first.',
  'host.copy': 'Copy',
  'host.copied': 'Copied',
  'login.title': 'Are you a technician?',
  'login.role': 'Technician',
  'activity.title': 'Recent activity',
  'activity.empty': 'Sessions with this computer will show up here.',
  'history.all': 'Whole history',
  'history.title': 'History',
  'history.yourSessions': 'Your sessions',
  'history.renameHint':
    'Kept by the server for one year. Name a computer: the name stays on all your sessions with it.',
  'history.thisComputer': 'On this computer',
  'history.thisComputerHint': 'Kept on this computer only, for one year at most.',
  'history.noVisit': 'Nobody has taken control of this computer yet.',
  'history.clear': "Clear this computer's history",
  'history.tookControl': ' took control of this computer',
  'history.youHelped': 'You helped ',
  'history.rename': 'Rename',
  'history.renameSave': 'OK',
  'history.today': 'Today at {time}',
  'history.yesterday': 'Yesterday at {time}',
  'history.date': '{date} at {time}',
  'history.lessThanMinute': 'less than a minute',
  'history.minutes': '{minutes} min',
  'history.hours': '{hours} h {minutes}',
  'history.running': 'in progress',
  'history.interrupted': 'interrupted',
  'files.title': 'Files',
  'files.empty': 'Files exchanged during a session will show up here.',
  'files.send': 'Send a file to this computer',
  'files.sendToTechnician': 'Send a file',
  'files.dropHint': 'Drop the file to send it',
  'files.waiting': 'Waiting for the other person to accept {file}…',
  'files.sending': 'Sending {file}: {percent} %',
  'files.saving': 'Saving {file} on the other computer…',
  'files.sent': '{file} is saved in the Downloads folder of the other computer.',
  'files.declined': '{file} was declined.',
  'files.busy': 'The other computer is already receiving a file.',
  'files.timeout': 'No answer for {file}.',
  'files.failed': '{file} could not be saved on the other computer.',
  'files.cancelled': 'Sending of {file} cancelled.',
  'files.tooBig': '{file} is too big ({max} maximum).',
  'files.emptyFile': '{file} is empty: nothing to send.',
  'files.oneAtATime': 'A file is already being sent.',
  'files.cancel': 'Cancel',
  'files.offerTitle': '{name} wants to send you a file',
  'files.offerWhere': 'It will be saved in your Downloads folder.',
  'files.offerWarning': 'Only accept a file you are expecting.',
  'files.accept': 'Accept',
  'files.decline': 'Decline',
  'files.receiving': 'Receiving {file}: {percent} %',
  'files.stop': 'Stop',
  'files.received': '{file} is saved in your Downloads folder.',
  'files.receiveFailed': '{file} could not be saved.',
  'files.receiveCancelled': 'Receiving of {file} stopped.',
  'files.statusSent': 'sent',
  'files.statusReceived': 'received',
  'files.statusDeclined': 'declined',
  'files.statusCancelled': 'cancelled',
  'files.statusFailed': 'failed',
  'files.statusInProgress': 'in progress',
  'files.show': 'Show',
  'shortcuts.button': 'Keyboard shortcuts (F1)',
  'shortcuts.title': 'Keyboard shortcuts',
  'shortcuts.host': 'On this computer',
  'shortcuts.stop': 'End the session at once',
  'shortcuts.decline': 'Decline a connection request',
  'shortcuts.viewer': 'When you help another computer',
  'shortcuts.fullscreen': 'Enter or leave full screen',
  'shortcuts.general': 'Everywhere',
  'shortcuts.help': 'Show this list',
  'shortcuts.note': 'While you help another computer, the other keys (F1, Esc…) are sent to it.',
  'keys.enter': 'Enter',
  'keys.escape': 'Esc',
  'keys.win': 'Win',
  'keys.shift': 'Shift',
  'keys.printScreen': 'PrtSc',
  'systemKeys.button': 'Shortcuts for the remote computer (Windows key, Alt+Tab…)',
  'systemKeys.title': 'Send to the remote computer',
  'systemKeys.hint': 'Your own computer keeps these keys for itself: these buttons send them.',
  'systemKeys.start': 'Start menu',
  'systemKeys.desktop': 'Show the desktop',
  'systemKeys.explorer': 'File explorer',
  'systemKeys.run': 'Run…',
  'systemKeys.switch': 'Switch window',
  'systemKeys.close': 'Close the window',
  'systemKeys.taskManager': 'Task manager',
  'systemKeys.screenshot': 'Screenshot',
  'systemKeys.ctrlAltDel':
    'Ctrl+Alt+Del cannot be sent: Windows does not let a program do it. For the task manager, use Ctrl+Shift+Esc above.',
  'consent.wants': 'wants to connect to this computer',
  'consent.ifAccepted': 'If you accept, they can:',
  'consent.sees': 'See your screen',
  'consent.seesWithSound': "See your screen and hear the computer's sound",
  'consent.controls': 'Use the mouse and keyboard',
  'consent.privacy':
    "Nothing is recorded, neither your screen nor the sound. The technician sees this computer's name.",
  'consent.stop': 'You can stop everything at any time with {keys}',
};

/** Every language must define exactly the same keys as English (checked by TypeScript). */
const fr: Record<keyof typeof en, string> = {
  'status.online': 'Connecté',
  'status.offline': 'Hors ligne',

  'host.title': "Quelqu'un va vous aider sur ce poste",
  'host.hint': 'Donnez-lui ces deux informations. Rien ne se passe sans votre accord.',
  'host.idLabel': 'Identifiant',
  'host.passwordLabel': 'Mot de passe',
  'host.newPassword': 'Changer',

  'viewer.title': 'Aider un autre poste',
  'viewer.idLabel': 'Identifiant du poste distant',
  'viewer.passwordLabel': 'Mot de passe',
  'viewer.connect': 'Se connecter',
  'viewer.cancel': 'Annuler',
  'viewer.waiting': "En attente de l'accord de l'autre personne…",
  'viewer.invalid-id': "L'ID doit contenir 9 chiffres.",
  'viewer.missing-password': 'Saisissez le mot de passe du poste distant.',
  'viewer.connected': 'Connecté à {id}',
  'viewer.connectedNamed': 'Connecté à {name} ({id})',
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
  'reject.login-required': "Connectez-vous d'abord à votre compte technicien.",
  'login.hint': "Votre nom est affiché à la personne que vous aidez, avant qu'elle accepte.",
  'login.username': 'Identifiant',
  'login.password': 'Mot de passe',
  'login.submit': 'Connexion',
  'login.checking': 'Connexion…',
  'login.logout': 'Déconnexion',
  'login.offline': 'Le serveur est hors ligne. Réessayez quand il sera revenu.',
  'login.invalid': 'Identifiant ou mot de passe incorrect.',
  'login.rate-limited': 'Trop de tentatives échouées. Réessayez dans 5 minutes.',
  'login.expired': 'Votre connexion a expiré. Reconnectez-vous.',
  'login.unavailable': "Ce serveur n'a pas de comptes techniciens.",

  'consent.title': 'Demande de prise en main',
  'consent.text': '{name} souhaite voir et contrôler votre écran.',
  'consent.warning':
    'Technicien vérifié par le serveur Remora. Acceptez seulement si vous attendez son aide.',
  'consent.countdown': 'Refus automatique dans {seconds} s',
  'consent.decline': 'Refuser',
  'consent.accept': 'Accepter',

  'session.hostBanner': 'Votre écran est partagé avec {name}',
  'session.hostBannerAudio': 'Votre écran et le son sont partagés avec {name}',
  'session.choosingScreen': "Choisissez l'écran à partager dans la fenêtre du système…",
  'session.end': 'Terminer la session',
  'session.emergencyHint': '({keys} pour couper immédiatement)',
  'session.emergencyStopped': 'Session coupée avec {keys}.',
  'control.allowed': '🖱️ Contrôle autorisé',
  'control.viewOnly': '👁️ Affichage seul',
  'clipboard.shared': '📋 Presse-papiers partagé',
  'clipboard.notShared': '📋 Presse-papiers non partagé',

  'toolbar.stats': 'Diagnostic de la connexion',
  'toolbar.mute': 'Couper le son distant',
  'toolbar.unmute': 'Rétablir le son distant',
  'toolbar.volume': 'Volume',
  'toolbar.fullscreen': 'Plein écran (Ctrl+Alt+Entrée)',
  'toolbar.exitFullscreen': 'Quitter le plein écran (Ctrl+Alt+Entrée)',

  'settings.title': 'Réglages',
  'settings.language': 'Langue',
  'settings.languageSystem': 'Langue du système',
  'settings.theme': 'Thème',
  'settings.themeSystem': 'Système',
  'settings.themeLight': 'Clair',
  'settings.themeDark': 'Sombre',
  'settings.server': 'Serveur',
  'settings.serverHint':
    'Ex : remora.example.com ou 192.168.1.9:8080. Laisser vide pour utiliser le serveur par défaut.',
  'settings.serverSave': 'Enregistrer',
  'settings.serverSaved': 'Enregistré.',
  'settings.serverInvalid': 'Adresse invalide (exemple : wss://remora.example.com).',
  'settings.serverBusy': "Terminez d'abord la session en cours.",
  'host.copy': 'Copier',
  'host.copied': 'Copié',
  'login.title': 'Vous êtes technicien\u00a0?',
  'login.role': 'Technicien',
  'activity.title': 'Activité récente',
  'activity.empty': 'Les sessions avec ce poste apparaîtront ici.',
  'history.all': "Tout l'historique",
  'history.title': 'Historique',
  'history.yourSessions': 'Vos interventions',
  'history.renameHint':
    'Gardées un an par le serveur. Nommez un poste : le nom reste sur toutes vos sessions avec lui.',
  'history.thisComputer': 'Sur ce poste',
  'history.thisComputerHint': 'Gardé sur ce poste uniquement, un an au plus.',
  'history.noVisit': "Personne n'a encore pris la main sur ce poste.",
  'history.clear': "Effacer l'historique de ce poste",
  'history.tookControl': ' a pris la main sur ce poste',
  'history.youHelped': 'Vous avez aidé ',
  'history.rename': 'Renommer',
  'history.renameSave': 'OK',
  'history.today': "Aujourd'hui à {time}",
  'history.yesterday': 'Hier à {time}',
  'history.date': '{date} à {time}',
  'history.lessThanMinute': "moins d'une minute",
  'history.minutes': '{minutes} min',
  'history.hours': '{hours} h {minutes}',
  'history.running': 'en cours',
  'history.interrupted': 'interrompue',
  'files.title': 'Fichiers',
  'files.empty': 'Les fichiers échangés pendant une session apparaîtront ici.',
  'files.send': 'Envoyer un fichier sur ce poste',
  'files.sendToTechnician': 'Envoyer un fichier',
  'files.dropHint': "Déposez le fichier pour l'envoyer",
  'files.waiting': "En attente de l'accord de la personne pour {file}…",
  'files.sending': 'Envoi de {file} : {percent} %',
  'files.saving': "Enregistrement de {file} sur l'autre poste…",
  'files.sent': "{file} est enregistré dans le dossier Téléchargements de l'autre poste.",
  'files.declined': '{file} a été refusé.',
  'files.busy': "L'autre poste reçoit déjà un fichier.",
  'files.timeout': 'Pas de réponse pour {file}.',
  'files.failed': "{file} n'a pas pu être enregistré sur l'autre poste.",
  'files.cancelled': 'Envoi de {file} annulé.',
  'files.tooBig': '{file} est trop gros ({max} maximum).',
  'files.emptyFile': '{file} est vide : rien à envoyer.',
  'files.oneAtATime': "Un fichier est déjà en cours d'envoi.",
  'files.cancel': 'Annuler',
  'files.offerTitle': '{name} veut vous envoyer un fichier',
  'files.offerWhere': 'Il sera enregistré dans votre dossier Téléchargements.',
  'files.offerWarning': "N'acceptez qu'un fichier que vous attendez.",
  'files.accept': 'Accepter',
  'files.decline': 'Refuser',
  'files.receiving': 'Réception de {file} : {percent} %',
  'files.stop': 'Arrêter',
  'files.received': '{file} est enregistré dans votre dossier Téléchargements.',
  'files.receiveFailed': "{file} n'a pas pu être enregistré.",
  'files.receiveCancelled': 'Réception de {file} arrêtée.',
  'files.statusSent': 'envoyé',
  'files.statusReceived': 'reçu',
  'files.statusDeclined': 'refusé',
  'files.statusCancelled': 'annulé',
  'files.statusFailed': 'échec',
  'files.statusInProgress': 'en cours',
  'files.show': 'Afficher',
  'shortcuts.button': 'Raccourcis clavier (F1)',
  'shortcuts.title': 'Raccourcis clavier',
  'shortcuts.host': 'Sur ce poste',
  'shortcuts.stop': 'Couper la session tout de suite',
  'shortcuts.decline': 'Refuser une demande de connexion',
  'shortcuts.viewer': 'Quand vous aidez un autre poste',
  'shortcuts.fullscreen': 'Passer en plein écran ou en sortir',
  'shortcuts.general': 'Partout',
  'shortcuts.help': 'Afficher cette liste',
  'shortcuts.note':
    'Pendant que vous aidez un poste, les autres touches (F1, Échap…) lui sont envoyées.',
  'keys.enter': 'Entrée',
  'keys.escape': 'Échap',
  'keys.win': 'Win',
  'keys.shift': 'Maj',
  'keys.printScreen': 'Impr. écran',
  'systemKeys.button': 'Raccourcis pour le poste distant (touche Windows, Alt+Tab…)',
  'systemKeys.title': 'Envoyer au poste distant',
  'systemKeys.hint': 'Votre ordinateur garde ces touches pour lui : ces boutons les envoient.',
  'systemKeys.start': 'Menu Démarrer',
  'systemKeys.desktop': 'Afficher le bureau',
  'systemKeys.explorer': 'Explorateur de fichiers',
  'systemKeys.run': 'Exécuter…',
  'systemKeys.switch': 'Changer de fenêtre',
  'systemKeys.close': 'Fermer la fenêtre',
  'systemKeys.taskManager': 'Gestionnaire des tâches',
  'systemKeys.screenshot': "Capture d'écran",
  'systemKeys.ctrlAltDel':
    'Ctrl+Alt+Suppr ne peut pas être envoyé : Windows ne laisse pas un programme le faire. Pour le gestionnaire des tâches, utilisez Ctrl+Maj+Échap ci-dessus.',
  'consent.wants': 'veut se connecter à ce poste',
  'consent.ifAccepted': 'Si vous acceptez, cette personne pourra\u00a0:',
  'consent.sees': 'Voir votre écran',
  'consent.seesWithSound': "Voir votre écran et entendre le son de l'ordinateur",
  'consent.controls': 'Utiliser la souris et le clavier',
  'consent.privacy':
    "Rien n'est enregistré, ni votre écran ni le son. Le technicien voit le nom de ce poste.",
  'consent.stop': 'Vous pourrez tout arrêter à tout moment avec {keys}',
};

export type TranslationKey = keyof typeof en;
type Params = Record<string, string>;

const languages: Record<Language, Record<TranslationKey, string>> = { en, fr };

/** Language currently displayed (the system's until the saved settings are applied). */
let current: Language = resolveLanguage('system', navigator.language);

/** Language currently displayed, for dates and numbers (Intl). */
export function currentLanguage(): Language {
  return current;
}

/** Changes the language and translates the whole page again, without reloading it. */
export function setLanguage(choice: LanguageChoice): void {
  current = resolveLanguage(choice, navigator.language);
  translatePage();
}

/** Translated text; `{name}`-style placeholders are replaced by `params`. */
export function t(key: TranslationKey, params: Params = {}): string {
  let text = languages[current][key];
  for (const [name, value] of Object.entries(params)) {
    text = text.replaceAll(`{${name}}`, value);
  }
  return text;
}

function isTranslationKey(key: string): key is TranslationKey {
  return key in en;
}

/**
 * Shows a translated text in `element` and REMEMBERS its key and parameters in the element's
 * `data-` attributes: when the language changes, translatePage() finds them and translates
 * the text again. Always use this instead of `textContent = t(...)`.
 */
export function setText(element: HTMLElement, key: TranslationKey, params: Params = {}): void {
  element.dataset.i18n = key;
  if (Object.keys(params).length > 0) {
    element.dataset.i18nParams = JSON.stringify(params);
  } else {
    delete element.dataset.i18nParams;
  }
  element.textContent = t(key, params);
}

/** Empties an element filled by setText (and forgets its key). */
export function clearText(element: HTMLElement): void {
  delete element.dataset.i18n;
  delete element.dataset.i18nParams;
  element.textContent = '';
}

/** Same as setText, for the tooltip and screen-reader label of an icon-only button. */
export function setLabel(element: HTMLElement, key: TranslationKey): void {
  element.dataset.i18nTitle = key;
  element.title = t(key);
  element.setAttribute('aria-label', t(key));
}

/** Parameters saved by setText. They are only ever shown as plain text (textContent). */
function readParams(json: string | undefined): Params {
  if (!json) return {};
  try {
    const value: unknown = JSON.parse(json);
    if (typeof value !== 'object' || value === null) return {};
    return Object.fromEntries(
      Object.entries(value).filter((entry): entry is [string, string] => {
        return typeof entry[1] === 'string';
      }),
    );
  } catch {
    return {};
  }
}

/** Translates every element that has a `data-i18n` or `data-i18n-title` attribute. */
export function translatePage(): void {
  document.documentElement.lang = current;
  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    const key = element.dataset.i18n;
    if (key && isTranslationKey(key)) {
      element.textContent = t(key, readParams(element.dataset.i18nParams));
    }
  }
  // Icon-only buttons: the text goes to the tooltip and to screen readers.
  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n-title]')) {
    const key = element.dataset.i18nTitle;
    if (key && isTranslationKey(key)) setLabel(element, key);
  }
}
