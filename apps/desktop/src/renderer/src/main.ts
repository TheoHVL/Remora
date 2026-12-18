import {
  decodeFileChunk,
  formatDeviceId,
  MAX_FILE_NAME_LENGTH,
  MAX_FILE_SIZE,
  normalizeDeviceId,
  parseHostEvent,
  parseViewerMessage,
  type FileDeclineReason,
  type FileEndResult,
  type FileMessage,
  type HistoryEntry,
  type LoginFailure,
  type RejectReason,
  type ServerMessage,
} from '@remora/shared';
import { buildConnectRequest, decideConnectRequest } from './connect-request.js';
import {
  clearText,
  currentLanguage,
  setLabel,
  setLanguage,
  setText,
  t,
  type TranslationKey,
} from './i18n.js';
import { formatDuration, formatSize, formatWhen } from './history-format.js';
import { sendFile } from './file-sender.js';
import { shortcutEvents, SYSTEM_SHORTCUTS } from './system-shortcuts.js';
import { addVisit, finishVisit, parseVisits, type HostVisit } from './host-history.js';
import { generatePassword } from './password.js';
import { computeCut, type Edge } from './home-shape.js';
import {
  DEFAULT_SETTINGS,
  isOneOf,
  LANGUAGE_CHOICES,
  normalizeServerUrl,
  parseSettings,
  THEME_CHOICES,
  type Settings,
} from './settings.js';
import { PeerConnection } from './peer-connection.js';
import {
  formatStats,
  summarizeEncoderStats,
  summarizeStats,
  type EncoderStats,
  type StatEntry,
} from './connection-stats.js';
import { SignalingClient } from './signaling-client.js';
import { captureViewerInput } from './viewer-input.js';
import logoUrl from '../../../resources/logo.svg';
// Fonts bundled with the app (SIL Open Font License): no Internet needed, nothing to load.
import '@fontsource-variable/unbounded';
import '@fontsource-variable/onest';

/**
 * Default server address, set at build time with the VITE_SIGNALING_URL variable.
 * The user can choose another one in the settings.
 */
const DEFAULT_SERVER_URL: string =
  (import.meta.env.VITE_SIGNALING_URL as string | undefined) ?? 'ws://localhost:8080';
/** Requests the host user does not answer are declined after this delay. */
const CONSENT_TIMEOUT_SECONDS = 60;
/** On entering fullscreen, the toolbar stays visible this long so the user knows where it is. */
const TOOLBAR_PEEK_MS = 2_500;
/** Key of the saved settings in the page's storage (kept by Electron in the user's profile). */
const SETTINGS_KEY = 'remora.settings';
/** Key of this computer's history (who took control of it), in the same storage. */
const VISITS_KEY = 'remora.visits';
/**
 * How many sessions the "Recent activity" corner shows (the rest is in the history panel):
 * 2, or 3 in a tall window. More would push the technician's form down.
 */
const tallWindow = window.matchMedia('(min-height: 860px)');
function recentActivityCount(): number {
  return tallWindow.matches ? 3 : 2;
}
/** Emergency disconnect shortcut, as written for the user (registered by the main process). */
const EMERGENCY_KEYS = navigator.userAgent.includes('Mac') ? '⌘⌥Q' : 'Ctrl+Alt+Q';

/** Finds an element of the page and checks its type at runtime. */
function element<T extends Element>(id: string, type: new () => T): T {
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`Missing or invalid element #${id}`);
  return found;
}

const ui = {
  status: element('status', HTMLElement),
  deviceId: element('device-id', HTMLElement),
  password: element('password', HTMLElement),
  home: element('home', HTMLElement),
  connectForm: element('connect-form', HTMLFormElement),
  targetId: element('target-id', HTMLInputElement),
  targetPassword: element('target-password', HTMLInputElement),
  passwordVisibility: element('password-visibility', HTMLButtonElement),
  loginForm: element('login-form', HTMLFormElement),
  loginUsername: element('login-username', HTMLInputElement),
  loginPassword: element('login-password', HTMLInputElement),
  loginButton: element('login-button', HTMLButtonElement),
  loginMessage: element('login-message', HTMLElement),
  accountBar: element('account-bar', HTMLElement),
  accountName: element('account-name', HTMLElement),
  accountInitial: element('account-initial', HTMLElement),
  viewerTitle: element('viewer-title', HTMLElement),
  activityList: element('activity-list', HTMLUListElement),
  activityEmpty: element('activity-empty', HTMLElement),
  historyOpen: element('history-open', HTMLButtonElement),
  historyTechnician: element('history-technician', HTMLElement),
  historyTechnicianList: element('history-technician-list', HTMLUListElement),
  historyHostList: element('history-host-list', HTMLUListElement),
  historyHostEmpty: element('history-host-empty', HTMLElement),
  historyClear: element('history-clear', HTMLButtonElement),
  copyId: element('copy-id', HTMLButtonElement),
  logoutButton: element('logout-button', HTMLButtonElement),
  connectButton: element('connect-button', HTMLButtonElement),
  cancelButton: element('cancel-button', HTMLButtonElement),
  connectMessage: element('connect-message', HTMLElement),
  viewerSession: element('viewer-session', HTMLElement),
  viewerSessionText: element('viewer-session-text', HTMLElement),
  hostBanner: element('host-banner', HTMLElement),
  hostBannerText: element('host-banner-text', HTMLElement),
  hostShortcut: element('host-shortcut', HTMLElement),
  consent: element('consent', HTMLDialogElement),
  consentName: element('consent-name', HTMLElement),
  consentSees: element('consent-sees', HTMLElement),
  consentStop: element('consent-stop', HTMLElement),
  consentCountdown: element('consent-countdown', HTMLElement),
  remoteVideo: element('remote-video', HTMLVideoElement),
  screenPlaceholder: element('screen-placeholder', HTMLElement),
  controlToggle: element('control-toggle', HTMLButtonElement),
  controlBadge: element('control-badge', HTMLElement),
  clipboardToggle: element('clipboard-toggle', HTMLButtonElement),
  clipboardBadge: element('clipboard-badge', HTMLElement),
  statsToggle: element('stats-toggle', HTMLButtonElement),
  statsPanel: element('stats-panel', HTMLElement),
  audioControls: element('audio-controls', HTMLElement),
  muteToggle: element('mute-toggle', HTMLButtonElement),
  volume: element('volume', HTMLInputElement),
  toolbar: element('viewer-toolbar', HTMLElement),
  fullscreenToggle: element('fullscreen-toggle', HTMLButtonElement),
  languageSelect: element('language-select', HTMLSelectElement),
  themeSelect: element('theme-select', HTMLSelectElement),
  serverForm: element('server-form', HTMLFormElement),
  serverUrl: element('server-url', HTMLInputElement),
  serverMessage: element('server-message', HTMLElement),
  filesList: element('files-list', HTMLUListElement),
  filesEmpty: element('files-empty', HTMLElement),
  fileSend: element('file-send', HTMLButtonElement),
  fileInput: element('file-input', HTMLInputElement),
  dropHint: element('drop-hint', HTMLElement),
  viewerFile: element('viewer-file', HTMLElement),
  viewerFileText: element('viewer-file-text', HTMLElement),
  viewerFileProgress: element('viewer-file-progress', HTMLProgressElement),
  viewerFileAction: element('viewer-file-action', HTMLButtonElement),
  hostFile: element('host-file', HTMLElement),
  hostFileText: element('host-file-text', HTMLElement),
  hostFileProgress: element('host-file-progress', HTMLProgressElement),
  hostFileAction: element('host-file-action', HTMLButtonElement),
  hostFileSend: element('host-file-send', HTMLButtonElement),
  systemKeysButton: element('system-keys-button', HTMLButtonElement),
  systemKeysPanel: element('system-keys-panel', HTMLElement),
  systemKeysList: element('system-keys-list', HTMLUListElement),
  fileOffer: element('file-offer', HTMLDialogElement),
  fileOfferHeading: element('file-offer-heading', HTMLElement),
  fileOfferName: element('file-offer-name', HTMLElement),
  fileOfferSize: element('file-offer-size', HTMLElement),
  fileOfferCountdown: element('file-offer-countdown', HTMLElement),
};

/**
 * - idle: nothing in progress
 * - waiting: viewer side, request sent, waiting for the host's answer
 * - viewer / host: in a session, on one side or the other
 */
type Role = 'idle' | 'waiting' | 'viewer' | 'host';
let role: Role = 'idle';
let password = '';
let consentTimer: ReturnType<typeof setInterval> | undefined;
/** WebRTC connection of the current session (both sides). */
let peer: PeerConnection | null = null;
/** Viewer: last encoder figures sent by the host (only the host can measure them). */
let hostEncoderStats: EncoderStats | null = null;
/** Host: STUN/TURN servers received with the pending connection request. */
let pendingIceServers: RTCIceServer[] = [];
/** Whether the signaling server is reachable. */
let online = false;
/**
 * Technician: login token and the server it belongs to. Also saved (encrypted) by the main
 * process, so that the technician stays logged in between launches.
 */
let savedLogin: { serverUrl: string; token: string } | null = null;
/** This computer's secret key (see RemoraApi.getDeviceKey). '' if it could not be read. */
const deviceKeyLoaded = window.remora.getDeviceKey().catch(() => '');
const savedLoginLoaded = window.remora.loadLogin().then((login) => {
  savedLogin = login;
});
/** Host side: name of the viewer of the pending request or current session. */
let viewerName = '';
/** Host side: this computer's name, sent to the technician once a session is accepted. */
let hostName = '';
void window.remora.getHostName().then((name) => {
  hostName = name;
});
/** Host side: start of the current session in this computer's history. */
let visitStartedAt: number | null = null;
/** Technician side: their own sessions, sent by the server (empty when logged out). */
let technicianHistory: HistoryEntry[] = [];
/** Viewer side: whether the remote screen has been received during this session. */
let screenReceived = false;
/**
 * Whether the viewer may control the mouse and keyboard. Decided by the HOST only: the viewer
 * just displays it. Even a modified viewer app cannot get around it, since the host drops
 * the events itself.
 */
let controlAllowed = true;
/**
 * Whether the clipboard is shared (in both directions). Decided by the HOST, like the control
 * mode: its clipboard may hold private things, so it can stop sharing it at any time.
 */
let clipboardAllowed = true;
let toolbarPeekTimer: ReturnType<typeof setTimeout> | undefined;

// ---------- Common ----------

function setOnline(isOnline: boolean): void {
  online = isOnline;
  setText(ui.status, online ? 'status.online' : 'status.offline');
  ui.status.classList.toggle('status--online', online);
  ui.status.classList.toggle('status--offline', !online);
  if (!online) ui.deviceId.textContent = '— — —';
}

function renewPassword(): void {
  password = generatePassword();
  ui.password.textContent = password;
}

/** `byUser`: the local user clicked "End session" / "Disconnect" (no error to show). */
function endSession(notifyPeer: boolean, byUser = false): void {
  if (notifyPeer) signaling.send({ type: 'end-session' });
  // The session ended before any image arrived: tell the viewer why nothing was shown.
  if (role === 'viewer' && !screenReceived && !byUser) {
    showConnectMessage('viewer.screenUnavailable');
  }
  screenReceived = false;
  leaveFullscreen();
  if (role === 'host') {
    window.remora.setRemoteControl(false);
    void window.remora.setHostSession(false);
  }
  setControlAllowed(true);
  window.remora.setClipboardSync(false);
  setClipboardAllowed(true);
  stopFileTransfers();
  ui.systemKeysPanel.hidePopover();
  peer?.close();
  peer = null;
  ui.remoteVideo.srcObject = null;
  ui.screenPlaceholder.hidden = false;
  ui.audioControls.hidden = true;
  if (role === 'host') {
    ui.hostBanner.hidden = true;
    renewPassword(); // one-time password: never reusable after a session
    if (visitStartedAt !== null) saveVisits(finishVisit(loadVisits(), visitStartedAt, Date.now()));
    visitStartedAt = null;
  }
  ui.viewerSession.hidden = true;
  ui.home.hidden = false;
  setWaiting(false);
  role = 'idle';
  renderHistory(); // "in progress" becomes a duration, "Clear" is allowed again
}

// ---------- Host side (the controlled device) ----------

function onConnectRequest(message: Extract<ServerMessage, { type: 'connect-request' }>): void {
  const decision = decideConnectRequest({
    busy: role !== 'idle' || ui.consent.open,
    expectedPassword: password,
    receivedPassword: message.password,
  });
  if (decision !== 'ask-user') {
    signaling.send({ type: 'connect-response', accepted: false, reason: decision });
    return;
  }

  // textContent (never innerHTML): the name comes from the network and is shown as plain text.
  ui.consentName.textContent = message.viewerName;
  viewerName = message.viewerName;
  pendingIceServers = message.iceServers ?? [];
  ui.consent.showModal();
  window.remora.requestAttention({
    title: t('consent.title'),
    body: t('consent.text', { name: message.viewerName }),
  });

  // Countdown shown to the user; the request is declined when it reaches 0.
  let secondsLeft = CONSENT_TIMEOUT_SECONDS;
  showCountdown(secondsLeft);
  consentTimer = setInterval(() => {
    secondsLeft -= 1;
    if (secondsLeft <= 0) {
      answerConsent(false, 'timeout');
    } else {
      showCountdown(secondsLeft);
    }
  }, 1_000);
}

function showCountdown(seconds: number): void {
  setText(ui.consentCountdown, 'consent.countdown', { seconds: String(seconds) });
}

function closeConsent(): void {
  clearInterval(consentTimer);
  if (ui.consent.open) {
    ui.consent.close();
    window.remora.clearAttention();
  }
}

function answerConsent(accepted: boolean, reason: RejectReason = 'declined'): void {
  closeConsent();
  if (!accepted) {
    signaling.send({ type: 'connect-response', accepted: false, reason });
    return;
  }
  // The computer's name only now: the user has just agreed to this technician's help.
  signaling.send({ type: 'connect-response', accepted: true, hostName: hostName || undefined });
  role = 'host';
  remoteLabel = viewerName;
  visitStartedAt = Date.now();
  saveVisits(addVisit(loadVisits(), viewerName, visitStartedAt));
  // Until the user has picked the screen in the system dialog, nothing is shared yet.
  setHostBanner('pending');
  ui.hostBanner.hidden = false;
  ui.hostShortcut.hidden = true;
  setText(ui.hostShortcut, 'session.emergencyHint', { keys: EMERGENCY_KEYS });
  void window.remora.setHostSession(true).then((works) => {
    // Only shown if the keys really work (another app may already use them).
    if (role === 'host') ui.hostShortcut.hidden = !works;
  });

  peer = new PeerConnection(pendingIceServers, {
    sendSignal: (data) => {
      signaling.send({ type: 'signal', data });
    },
    onFailed: () => {
      endSession(true);
    },
    onChannelOpen: () => {
      // The viewer learns the current mode, and the mouse/keyboard are enabled if allowed.
      peer?.send({ type: 'control-mode', allowed: controlAllowed });
      window.remora.setRemoteControl(controlAllowed);
      peer?.send({ type: 'clipboard-mode', allowed: clipboardAllowed });
      window.remora.setClipboardSync(clipboardAllowed);
      peer?.send({ type: 'file-transfer-ready', maxSize: MAX_FILE_SIZE });
    },
    onChannelMessage: (data) => {
      const message = parseViewerMessage(data);
      if (!message || role !== 'host') return;
      switch (message.type) {
        case 'clipboard':
          if (clipboardAllowed) window.remora.writeClipboard(message.text);
          return;
        case 'file-transfer-ready':
        case 'file-offer':
        case 'file-cancel':
        case 'file-answer':
        case 'file-end':
          onFileMessage(message);
          return;
        default:
          // Filtered here (host page) and checked again in the main process.
          if (controlAllowed) window.remora.sendInput(message);
      }
    },
    onFileChunk,
  });
  // If the screen capture is refused (e.g. the user closes the system picker), end the session.
  peer
    .startAsHost()
    .then(({ audio }) => {
      if (role === 'host') setHostBanner(audio ? 'sharing-audio' : 'sharing');
    })
    .catch((error: unknown) => {
      console.error('Screen capture failed', error);
      endSession(true);
    });
}

/**
 * Every second: the viewer refreshes its diagnostic panel while it is shown, and the host
 * sends its encoder figures to the viewer for that panel.
 */
setInterval(() => {
  if (!peer) return;
  if (role === 'viewer' && ui.statsPanel.hidden) return;
  const current = peer;
  current
    .getStats()
    .then((report) => {
      // RTCStatsReport is a Map of id -> stat object.
      const stats = [...report.values()] as StatEntry[];
      if (role === 'host') {
        current.send({ type: 'encoder-stats', ...summarizeEncoderStats(stats) });
      } else if (role === 'viewer') {
        ui.statsPanel.textContent = formatStats({
          ...summarizeStats(stats),
          encoder: hostEncoderStats,
        });
      }
    })
    .catch(() => undefined);
}, 1_000);

/** Updates the mode on screen: toggle button (host) and badge (viewer). */
function setControlAllowed(allowed: boolean): void {
  controlAllowed = allowed;
  const label = allowed ? 'control.allowed' : 'control.viewOnly';
  setText(ui.controlToggle, label);
  ui.controlToggle.setAttribute('aria-pressed', String(allowed));
  setText(ui.controlBadge, label);
  ui.controlBadge.classList.toggle('badge--off', !allowed);
  ui.remoteVideo.classList.toggle('screen-video--view-only', !allowed);
  // The system shortcuts are keys too: only while the host allows control.
  ui.systemKeysButton.disabled = !allowed;
  if (!allowed) ui.systemKeysPanel.hidePopover();
}

/** Host: switches between "control allowed" and "view only" at any time. */
function toggleControl(): void {
  if (role !== 'host') return;
  setControlAllowed(!controlAllowed);
  window.remora.setRemoteControl(controlAllowed);
  peer?.send({ type: 'control-mode', allowed: controlAllowed });
}

/** Updates the clipboard mode on screen: toggle button (host) and badge (viewer). */
function setClipboardAllowed(allowed: boolean): void {
  clipboardAllowed = allowed;
  const label = allowed ? 'clipboard.shared' : 'clipboard.notShared';
  setText(ui.clipboardToggle, label);
  ui.clipboardToggle.setAttribute('aria-pressed', String(allowed));
  setText(ui.clipboardBadge, label);
  ui.clipboardBadge.classList.toggle('badge--off', !allowed);
}

/** Host: starts or stops sharing the clipboard at any time. */
function toggleClipboard(): void {
  if (role !== 'host') return;
  setClipboardAllowed(!clipboardAllowed);
  window.remora.setClipboardSync(clipboardAllowed);
  peer?.send({ type: 'clipboard-mode', allowed: clipboardAllowed });
}

/** Both sides: text copied on this computer goes to the other one while the clipboard is shared. */
window.remora.onClipboardChange((text) => {
  if (role === 'idle' || !clipboardAllowed) return;
  if (peer?.send({ type: 'clipboard', text }) === false) {
    console.warn('Clipboard text not sent (channel closed or text too big)');
  }
});

/** The banner says what is really happening: waiting for the screen choice, or sharing. */
function setHostBanner(state: 'pending' | 'sharing' | 'sharing-audio'): void {
  ui.hostBanner.classList.toggle('banner--pending', state === 'pending');
  // textContent (never innerHTML): the name comes from the network and is shown as plain text.
  if (state === 'pending') {
    setText(ui.hostBannerText, 'session.choosingScreen');
  } else {
    // The user must know when the computer's sound is heard by the other person too.
    const key = state === 'sharing-audio' ? 'session.hostBannerAudio' : 'session.hostBanner';
    setText(ui.hostBannerText, key, { name: viewerName });
  }
}

/** Host: the user pressed the emergency shortcut (input is already cut by the main process). */
window.remora.onEmergencyStop(() => {
  if (role !== 'host') return;
  endSession(true, true);
  window.remora.requestAttention({
    title: 'Remora',
    body: t('session.emergencyStopped', { keys: EMERGENCY_KEYS }),
  });
});

// ---------- Files (in both directions) ----------

/*
 * Either side can send a file to the other one: the technician from the toolbar (or by
 * dropping it on the remote screen), the person helped from the banner. The one who receives
 * always accepts each file first. One transfer at a time per session, whatever its direction.
 */

/** One line of the "Files" corner. Kept in memory only: the list is empty at each launch. */
interface FileLine {
  direction: 'in' | 'out';
  name: string;
  size: number;
  at: number;
  status: 'progress' | 'sent' | 'received' | 'declined' | 'cancelled' | 'failed';
  /** Received file: handle used to show it in its folder. */
  handle?: number;
}

/** The receiver has this long to accept a file before it is declined. */
const FILE_OFFER_TIMEOUT_SECONDS = 60;
/** A finished transfer's message stays this long on screen. */
const FILE_MESSAGE_MS = 8_000;
/** Lines kept in the "Files" corner (the most recent ones are shown). */
const MAX_FILE_LINES = 20;

const fileLines: FileLine[] = [];
/**
 * Number of the next transfer. Random start: a chunk left over from another session can
 * never be taken for a part of the current file.
 */
let nextTransferId = 1 + Math.floor(Math.random() * 2 ** 30);
/** Whether the other app can receive files (it said so), and up to which size. */
let filesAvailable = false;
let fileMaxSize = MAX_FILE_SIZE;
/** The file this app offers or sends. */
let outgoing: {
  id: number;
  file: File;
  line: FileLine;
  controller: AbortController;
} | null = null;
/** The file the other app offers or sends to this one. */
let incoming: {
  id: number;
  name: string;
  size: number;
  received: number;
  /** Given by the main process once the user has accepted. */
  handle: number | null;
  line: FileLine | null;
} | null = null;
let fileOfferTimer: ReturnType<typeof setInterval> | undefined;
let fileMessageTimer: ReturnType<typeof setTimeout> | undefined;
/** What the button next to the transfer's message does (Cancel, Stop, Show). */
let fileAction: (() => void) | null = null;

function addFileLine(direction: FileLine['direction'], name: string, size: number): FileLine {
  const line: FileLine = { direction, name, size, at: Date.now(), status: 'progress' };
  fileLines.unshift(line);
  fileLines.length = Math.min(fileLines.length, MAX_FILE_LINES);
  renderFiles();
  return line;
}

function setFileStatus(line: FileLine, status: FileLine['status']): void {
  line.status = status;
  renderFiles();
}

const FILE_STATUS_TEXT: Record<FileLine['status'], TranslationKey> = {
  progress: 'files.statusInProgress',
  sent: 'files.statusSent',
  received: 'files.statusReceived',
  declined: 'files.statusDeclined',
  cancelled: 'files.statusCancelled',
  failed: 'files.statusFailed',
};

/** The "Files" corner: files sent or received since the app started. */
function renderFiles(): void {
  const lines = fileLines.slice(0, recentActivityCount()).map((file) => {
    const li = document.createElement('li');
    li.className = `activity-item activity-item--${file.direction}`;
    li.append(span('activity-icon', file.direction === 'in' ? '↙' : '↗'));
    const text = span('activity-text');
    const name = document.createElement('strong');
    name.className = 'file-name';
    name.textContent = file.name; // the name comes from the network: plain text only
    const meta = [
      formatSize(file.size, currentLanguage()),
      formatWhen(file.at, Date.now(), currentLanguage(), t),
      t(FILE_STATUS_TEXT[file.status]),
    ];
    const nameLine = span('activity-line');
    nameLine.append(name);
    text.append(nameLine, span('activity-meta', meta.join(' · ')));
    li.append(text);
    const handle = file.handle;
    if (handle !== undefined) {
      const show = document.createElement('button');
      show.type = 'button';
      show.className = 'link-button activity-rename';
      show.textContent = t('files.show');
      show.addEventListener('click', () => {
        window.remora.showReceivedFile(handle);
      });
      li.append(show);
    }
    return li;
  });
  ui.filesList.replaceChildren(...lines);
  ui.filesEmpty.hidden = lines.length > 0;
}

/**
 * Shows where the transfer stands: over the remote screen (technician) or under the banner
 * (person helped). `percent`: progress bar, if given. `action`: the button next to the text.
 * A final message disappears after a few seconds.
 */
function showFileMessage(
  key: TranslationKey,
  params: Record<string, string>,
  options: {
    percent?: number;
    action?: { label: TranslationKey; run: () => void };
    final?: boolean;
  } = {},
): void {
  const [box, text, progress, button] =
    role === 'viewer'
      ? [ui.viewerFile, ui.viewerFileText, ui.viewerFileProgress, ui.viewerFileAction]
      : [ui.hostFile, ui.hostFileText, ui.hostFileProgress, ui.hostFileAction];
  clearTimeout(fileMessageTimer);
  syncFileSendButtons();
  setText(text, key, params);
  progress.hidden = options.percent === undefined;
  progress.value = options.percent ?? 0;
  fileAction = options.action?.run ?? null;
  if (options.action) setText(button, options.action.label);
  button.hidden = !options.action;
  box.hidden = false;
  if (options.final) {
    fileMessageTimer = setTimeout(hideFileMessages, FILE_MESSAGE_MS);
  }
}

/** One transfer at a time: "Send a file" is disabled while one is offered or running. */
function syncFileSendButtons(): void {
  const busy = outgoing !== null || incoming !== null;
  ui.fileSend.disabled = busy;
  ui.hostFileSend.disabled = busy;
}

function hideFileMessages(): void {
  syncFileSendButtons();
  clearTimeout(fileMessageTimer);
  fileAction = null;
  ui.viewerFile.hidden = true;
  ui.hostFile.hidden = true;
}

function percentOf(done: number, total: number): number {
  return Math.min(100, Math.floor((done * 100) / total));
}

/** Shows the "Send a file" button once the other app says it can receive files. */
function setFilesAvailable(available: boolean, maxSize: number): void {
  filesAvailable = available;
  fileMaxSize = Math.min(maxSize, MAX_FILE_SIZE);
  ui.fileSend.hidden = !available || role !== 'viewer';
  ui.hostFileSend.hidden = !available || role !== 'host';
}

/** The name of the other side, as shown in this app ("Alice Martin", "PC-ACCUEIL"). */
let remoteLabel = '';

/** Offers a file to the other side, who must accept it first. */
function offerFile(file: File): void {
  if ((role !== 'viewer' && role !== 'host') || !filesAvailable || !peer) return;
  const name = file.name.slice(0, MAX_FILE_NAME_LENGTH);
  if (outgoing || incoming) {
    showFileMessage('files.oneAtATime', {}, { final: true });
    return;
  }
  if (file.size === 0) {
    showFileMessage('files.emptyFile', { file: name }, { final: true });
    return;
  }
  if (file.size > fileMaxSize) {
    const max = formatSize(fileMaxSize, currentLanguage());
    showFileMessage('files.tooBig', { file: name, max }, { final: true });
    return;
  }
  const id = nextTransferId++;
  outgoing = {
    id,
    file,
    line: addFileLine('out', name, file.size),
    controller: new AbortController(),
  };
  peer.send({ type: 'file-offer', id, name, size: file.size });
  showFileMessage('files.waiting', { file: name }, { action: cancelAction });
}

const cancelAction = { label: 'files.cancel', run: cancelOutgoing } as const;
const stopAction = {
  label: 'files.stop',
  run: () => {
    stopIncoming('cancelled');
  },
} as const;

/** The other side answered. If accepted, the file is sent at once. */
function onFileAnswer(id: number, accepted: boolean, reason?: FileDeclineReason): void {
  const transfer = outgoing;
  if (!transfer || transfer.id !== id || !peer) return;
  const file = { file: transfer.line.name };
  if (!accepted) {
    outgoing = null;
    const key: TranslationKey =
      reason === 'busy'
        ? 'files.busy'
        : reason === 'timeout'
          ? 'files.timeout'
          : reason === 'failed'
            ? 'files.failed'
            : 'files.declined';
    setFileStatus(transfer.line, reason === 'failed' ? 'failed' : 'declined');
    showFileMessage(key, file, { final: true });
    return;
  }
  showFileMessage('files.sending', { ...file, percent: '0' }, { percent: 0, action: cancelAction });
  let shown = 0;
  sendFile(transfer.file, id, peer.files, transfer.controller.signal, (sent) => {
    const percent = percentOf(sent, transfer.file.size);
    if (outgoing !== transfer || percent === shown) return;
    shown = percent;
    showFileMessage(
      'files.sending',
      { ...file, percent: String(percent) },
      { percent, action: cancelAction },
    );
  })
    .then(() => {
      // Everything has left: the other app now writes the end of the file to its disk.
      if (outgoing === transfer) {
        showFileMessage('files.saving', file, { percent: 100, action: cancelAction });
      }
    })
    .catch((error: unknown) => {
      if (outgoing !== transfer) return; // cancelled, or already finished by the other side
      console.error('File sending failed', error);
      outgoing = null;
      peer?.send({ type: 'file-cancel', id });
      setFileStatus(transfer.line, 'failed');
      showFileMessage('files.failed', file, { final: true });
    });
}

/** The other app says how the transfer ended (saved, stopped by its user, error). */
function onFileEnd(id: number, result: FileEndResult): void {
  const transfer = outgoing;
  if (!transfer || transfer.id !== id) return;
  outgoing = null;
  transfer.controller.abort(); // stops sending if the other side stopped first
  const file = { file: transfer.line.name };
  if (result === 'saved') {
    setFileStatus(transfer.line, 'sent');
    showFileMessage('files.sent', file, { final: true });
  } else {
    setFileStatus(transfer.line, result);
    const key = result === 'cancelled' ? 'files.cancelled' : 'files.failed';
    showFileMessage(key, file, { final: true });
  }
}

/** Cancel, before the answer or while sending. */
function cancelOutgoing(): void {
  const transfer = outgoing;
  if (!transfer) return;
  outgoing = null;
  transfer.controller.abort();
  peer?.send({ type: 'file-cancel', id: transfer.id });
  setFileStatus(transfer.line, 'cancelled');
  showFileMessage('files.cancelled', { file: transfer.line.name }, { final: true });
}

/** The other side offers a file. Nothing is written without this user's agreement. */
function onFileOffer(offer: { id: number; name: string; size: number }): void {
  if (incoming || outgoing || ui.fileOffer.open || ui.consent.open) {
    peer?.send({ type: 'file-answer', id: offer.id, accepted: false, reason: 'busy' });
    return;
  }
  incoming = { ...offer, received: 0, handle: null, line: null };
  syncFileSendButtons();
  // textContent through setText: the names come from the network, shown as plain text.
  setText(ui.fileOfferHeading, 'files.offerTitle', { name: remoteLabel });
  ui.fileOfferName.textContent = offer.name;
  ui.fileOfferSize.textContent = formatSize(offer.size, currentLanguage());
  ui.fileOffer.showModal();
  window.remora.requestAttention({
    title: t('files.offerTitle', { name: remoteLabel }),
    body: offer.name,
  });
  let secondsLeft = FILE_OFFER_TIMEOUT_SECONDS;
  setText(ui.fileOfferCountdown, 'consent.countdown', { seconds: String(secondsLeft) });
  fileOfferTimer = setInterval(() => {
    secondsLeft -= 1;
    if (secondsLeft <= 0) {
      void answerFileOffer(false, 'timeout');
    } else {
      setText(ui.fileOfferCountdown, 'consent.countdown', { seconds: String(secondsLeft) });
    }
  }, 1_000);
}

function closeFileOffer(): void {
  clearInterval(fileOfferTimer);
  if (ui.fileOffer.open) {
    ui.fileOffer.close();
    window.remora.clearAttention();
  }
  // Viewer: the keyboard goes back to the remote screen.
  if (role === 'viewer') ui.remoteVideo.focus();
}

/** The user accepted or declined the file (or did not answer in time). */
async function answerFileOffer(
  accepted: boolean,
  reason: FileDeclineReason = 'declined',
): Promise<void> {
  closeFileOffer();
  const transfer = incoming;
  if (!transfer) return;
  if (!accepted) {
    incoming = null;
    syncFileSendButtons();
    peer?.send({ type: 'file-answer', id: transfer.id, accepted: false, reason });
    return;
  }
  const handle = await window.remora
    .receiveFileStart(transfer.name, transfer.size)
    .catch(() => null);
  if (incoming !== transfer) {
    // Cancelled by the other side, or the session ended, in the meantime.
    if (handle !== null) window.remora.receiveFileAbort(handle);
    return;
  }
  if (handle === null) {
    incoming = null;
    peer?.send({ type: 'file-answer', id: transfer.id, accepted: false, reason: 'failed' });
    showFileMessage('files.receiveFailed', { file: transfer.name }, { final: true });
    return;
  }
  transfer.handle = handle;
  transfer.line = addFileLine('in', transfer.name, transfer.size);
  peer?.send({ type: 'file-answer', id: transfer.id, accepted: true });
  const params = { file: transfer.name, percent: '0' };
  showFileMessage('files.receiving', params, { percent: 0, action: stopAction });
}

/** A part of the file. Only kept for the accepted transfer, never beyond its size. */
function onFileChunk(data: unknown): void {
  const chunk = decodeFileChunk(data);
  const transfer = incoming;
  if (!chunk || !transfer || transfer.id !== chunk.id || transfer.handle === null) return;
  const before = percentOf(transfer.received, transfer.size);
  transfer.received += chunk.data.byteLength;
  if (transfer.received > transfer.size) {
    stopIncoming('failed');
    return;
  }
  window.remora.receiveFileChunk(transfer.handle, chunk.data);
  const percent = percentOf(transfer.received, transfer.size);
  if (percent !== before) {
    const params = { file: transfer.name, percent: String(percent) };
    showFileMessage('files.receiving', params, { percent, action: stopAction });
  }
  if (transfer.received === transfer.size) void finishIncoming(transfer.handle);
}

/** All the data arrived. The main process gives the file its final name. */
async function finishIncoming(handle: number): Promise<void> {
  const transfer = incoming;
  if (!transfer?.line) return;
  incoming = null;
  const line = transfer.line;
  const savedName = await window.remora.receiveFileEnd(handle).catch(() => null);
  if (savedName === null) {
    peer?.send({ type: 'file-end', id: transfer.id, result: 'failed' });
    setFileStatus(line, 'failed');
    showFileMessage('files.receiveFailed', { file: transfer.name }, { final: true });
    return;
  }
  peer?.send({ type: 'file-end', id: transfer.id, result: 'saved' });
  line.name = savedName; // "report (1).pdf" if the name was taken
  line.handle = handle;
  setFileStatus(line, 'received');
  showFileMessage(
    'files.received',
    { file: savedName },
    {
      final: true,
      action: {
        label: 'files.show',
        run: () => {
          window.remora.showReceivedFile(handle);
        },
      },
    },
  );
}

/** Stops the file being received; what was written is deleted. */
function stopIncoming(result: 'cancelled' | 'failed', notifySender = true): void {
  const transfer = incoming;
  if (!transfer) return;
  incoming = null;
  closeFileOffer();
  if (transfer.handle !== null) window.remora.receiveFileAbort(transfer.handle);
  if (notifySender) peer?.send({ type: 'file-end', id: transfer.id, result });
  if (transfer.line) setFileStatus(transfer.line, result);
  const key = result === 'cancelled' ? 'files.receiveCancelled' : 'files.receiveFailed';
  showFileMessage(key, { file: transfer.name }, { final: true });
}

/** The other side cancelled (before the answer or while sending). */
function onFileCancelled(id: number): void {
  if (incoming?.id === id) stopIncoming('cancelled', false);
}

/** End of session: every transfer stops, an incomplete file is deleted. */
function stopFileTransfers(): void {
  if (outgoing) {
    outgoing.controller.abort();
    setFileStatus(outgoing.line, 'cancelled');
    outgoing = null;
  }
  if (incoming) {
    if (incoming.handle !== null) window.remora.receiveFileAbort(incoming.handle);
    if (incoming.line) setFileStatus(incoming.line, 'cancelled');
    incoming = null;
  }
  closeFileOffer();
  hideFileMessages();
  setFilesAvailable(false, MAX_FILE_SIZE);
  ui.dropHint.hidden = true;
}

/** File messages are the same in both directions: both apps handle all of them. */
function onFileMessage(message: FileMessage): void {
  switch (message.type) {
    case 'file-transfer-ready':
      setFilesAvailable(true, message.maxSize);
      break;
    case 'file-offer':
      onFileOffer(message);
      break;
    case 'file-cancel':
      onFileCancelled(message.id);
      break;
    case 'file-answer':
      onFileAnswer(message.id, message.accepted, message.reason);
      break;
    case 'file-end':
      onFileEnd(message.id, message.result);
      break;
  }
}

// ---------- Viewer side (the technician) ----------

function setWaiting(waiting: boolean): void {
  ui.connectButton.disabled = waiting;
  ui.cancelButton.hidden = !waiting;
  for (const input of [ui.targetId, ui.targetPassword]) input.disabled = waiting;
  ui.passwordVisibility.disabled = waiting;
  ui.logoutButton.disabled = waiting;
}

/** Viewer: shows or hides the password typed in the form (to check for a typo). */
function setPasswordVisible(visible: boolean): void {
  ui.targetPassword.type = visible ? 'text' : 'password';
  ui.passwordVisibility.setAttribute('aria-pressed', String(visible));
  setLabel(ui.passwordVisibility, visible ? 'viewer.hidePassword' : 'viewer.showPassword');
}

function showConnectMessage(key: TranslationKey): void {
  setText(ui.connectMessage, key);
}

function onSubmit(event: SubmitEvent): void {
  event.preventDefault();
  if (role !== 'idle') return;

  const request = buildConnectRequest({
    targetId: ui.targetId.value,
    password: ui.targetPassword.value,
  });
  if (!request.ok) {
    showConnectMessage(`viewer.${request.error}`);
    return;
  }

  role = 'waiting';
  setWaiting(true);
  showConnectMessage('viewer.waiting');
  signaling.send(request.message);
}

function cancelRequest(): void {
  if (role !== 'waiting') return;
  signaling.send({ type: 'cancel-request' });
  role = 'idle';
  setWaiting(false);
  clearText(ui.connectMessage);
}

function onAccepted(iceServers: RTCIceServer[], remoteName?: string): void {
  if (role !== 'waiting') {
    // The host accepted just after we cancelled: close the session right away.
    signaling.send({ type: 'end-session' });
    return;
  }
  role = 'viewer';
  hostEncoderStats = null; // figures of a previous session are not relevant
  setFilesAvailable(false, MAX_FILE_SIZE); // until the other app says it can receive files
  setWaiting(false);
  clearText(ui.connectMessage);
  ui.targetPassword.value = '';
  setPasswordVisible(false); // never left visible for the next person at this computer
  const id = formatDeviceId(normalizeDeviceId(ui.targetId.value));
  remoteLabel = remoteName ?? id;
  // textContent through setText: the name comes from the other computer, shown as plain text.
  if (remoteName) setText(ui.viewerSessionText, 'viewer.connectedNamed', { name: remoteName, id });
  else setText(ui.viewerSessionText, 'viewer.connected', { id });
  ui.home.hidden = true;
  ui.viewerSession.hidden = false;

  peer = new PeerConnection(iceServers, {
    sendSignal: (data) => {
      signaling.send({ type: 'signal', data });
    },
    onChannelOpen: () => {
      // The person helped can send files to the technician too.
      peer?.send({ type: 'file-transfer-ready', maxSize: MAX_FILE_SIZE });
    },
    onRemoteStream: (stream) => {
      ui.remoteVideo.srcObject = stream;
      // Called once per track: the sound controls appear when the host shares its sound.
      ui.audioControls.hidden = stream.getAudioTracks().length === 0;
      ui.screenPlaceholder.hidden = true;
      screenReceived = true;
    },
    onFailed: () => {
      endSession(true);
    },
    onChannelMessage: (data) => {
      const event = parseHostEvent(data);
      if (event?.type === 'control-mode') setControlAllowed(event.allowed);
      if (event?.type === 'clipboard-mode') {
        // The viewer's clipboard is shared only once the host says so, and as long as it does.
        setClipboardAllowed(event.allowed);
        window.remora.setClipboardSync(event.allowed);
      }
      if (event?.type === 'clipboard' && clipboardAllowed) window.remora.writeClipboard(event.text);
      if (event?.type === 'encoder-stats') hostEncoderStats = event;
      switch (event?.type) {
        case 'file-transfer-ready':
        case 'file-offer':
        case 'file-cancel':
        case 'file-answer':
        case 'file-end':
          onFileMessage(event);
      }
    },
    onFileChunk,
  });
}

/**
 * Viewer: the "Shortcuts" menu, one button per shortcut. Its texts are set with setText, so
 * they follow the language.
 */
function buildSystemKeys(): void {
  const items = SYSTEM_SHORTCUTS.map((shortcut) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'system-key';
    const description = document.createElement('span');
    setText(description, shortcut.description);
    const keys = span('keys');
    for (const key of shortcut.keys) {
      const kbd = document.createElement('kbd');
      if (typeof key.label === 'string') setText(kbd, key.label);
      else kbd.textContent = key.label.text;
      keys.append(kbd);
    }
    button.append(description, keys);
    button.addEventListener('click', () => {
      // Sent like keys typed by the technician: the host drops them in view-only mode.
      if (role === 'viewer' && controlAllowed) {
        for (const event of shortcutEvents(shortcut.keys)) peer?.send(event);
      }
      ui.systemKeysPanel.hidePopover();
      ui.remoteVideo.focus();
    });
    const li = document.createElement('li');
    li.append(button);
    return li;
  });
  ui.systemKeysList.replaceChildren(...items);
}

/** Viewer: the remote screen fills the whole monitor, the toolbar slides in from the top. */
function toggleFullscreen(): void {
  // Decided by the main process from the window's real state, never from a copy kept here.
  window.remora.toggleFullscreen();
}

/**
 * Ctrl+Alt+Enter toggles fullscreen and is NOT sent to the remote device (the same shortcut
 * as in VMware). Listened to on `document` in the capture phase: it runs before the remote
 * screen's own listener, which then never sees the key.
 */
function isFullscreenShortcut(event: KeyboardEvent): boolean {
  return role === 'viewer' && event.ctrlKey && event.altKey && event.key === 'Enter';
}

function leaveFullscreen(): void {
  window.remora.setFullscreen(false); // does nothing if the window is not in fullscreen
}

/** Called after every change, whatever caused it (button, end of session, system). */
function onFullscreenChange(fullscreen: boolean): void {
  document.body.classList.toggle('is-fullscreen', fullscreen);
  setLabel(ui.fullscreenToggle, fullscreen ? 'toolbar.exitFullscreen' : 'toolbar.fullscreen');

  // Shows the toolbar for a moment, then lets it hide at the top edge.
  clearTimeout(toolbarPeekTimer);
  ui.toolbar.classList.toggle('toolbar--peek', fullscreen);
  if (fullscreen) {
    toolbarPeekTimer = setTimeout(() => {
      ui.toolbar.classList.remove('toolbar--peek');
    }, TOOLBAR_PEEK_MS);
  }
  // The keyboard goes back to the remote screen (not to the button that was just clicked,
  // where Space or Enter would toggle fullscreen again).
  if (role === 'viewer') ui.remoteVideo.focus();
}

function onRejected(reason: RejectReason): void {
  if (role !== 'waiting') return;
  role = 'idle';
  setWaiting(false);
  showConnectMessage(`reject.${reason}`);
  if (reason === 'login-required') setAccount(null);
}

// ---------- Technician account ----------

/** Shows the login form, or the account and the connection form once logged in. */
function setAccount(next: { username: string; displayName: string } | null): void {
  ui.loginForm.hidden = next !== null;
  ui.accountBar.hidden = next === null;
  ui.connectForm.hidden = next === null;
  setText(ui.viewerTitle, next ? 'viewer.title' : 'login.title');
  // textContent (never innerHTML): the name comes from the server and is shown as plain text.
  ui.accountName.textContent = next?.displayName ?? '';
  ui.accountInitial.textContent = next?.displayName.charAt(0).toUpperCase() ?? '';
  if (next) {
    signaling.send({ type: 'get-history' });
  } else {
    technicianHistory = [];
    renderHistory();
  }
}

/** After each (re)connection to the server: logs in again with the token, if any. */
function authenticateWithSavedLogin(): void {
  // Only to the server that gave it: a token is never sent to another server.
  if (savedLogin?.serverUrl === serverUrl()) {
    signaling.send({ type: 'authenticate', token: savedLogin.token });
  }
}

function onLoginSubmit(event: SubmitEvent): void {
  event.preventDefault();
  if (!online) {
    setText(ui.loginMessage, 'login.offline');
    return;
  }
  ui.loginButton.disabled = true;
  setText(ui.loginMessage, 'login.checking');
  signaling.send({
    type: 'login',
    username: ui.loginUsername.value.trim(),
    password: ui.loginPassword.value,
  });
}

function onLoggedIn(message: Extract<ServerMessage, { type: 'logged-in' }>): void {
  ui.loginButton.disabled = false;
  ui.loginPassword.value = ''; // never kept: the token is used from now on
  clearText(ui.loginMessage);
  if (message.token) {
    savedLogin = { serverUrl: serverUrl(), token: message.token };
    void window.remora.saveLogin(savedLogin);
  }
  setAccount({ username: message.username, displayName: message.displayName });
}

function onLoginFailed(reason: LoginFailure): void {
  ui.loginButton.disabled = false;
  if (reason === 'expired') forgetLogin();
  setAccount(null);
  setText(ui.loginMessage, `login.${reason}`);
}

function forgetLogin(): void {
  savedLogin = null;
  void window.remora.saveLogin(null);
}

function logout(): void {
  if (role !== 'idle') return;
  signaling.send({ type: 'logout' }); // the server deletes the token
  forgetLogin();
  setAccount(null);
  clearText(ui.loginMessage);
  clearText(ui.connectMessage);
}

// ---------- History ----------

function loadVisits(): HostVisit[] {
  try {
    return parseVisits(localStorage.getItem(VISITS_KEY), Date.now());
  } catch {
    return []; // storage unavailable: no history, the app still works
  }
}

function saveVisits(visits: HostVisit[]): void {
  try {
    localStorage.setItem(VISITS_KEY, JSON.stringify(visits));
  } catch (error) {
    console.error('Could not save the history', error);
  }
  renderHistory();
}

/** One line of history, built with textContent only: names come from the network. */
interface ActivityItem {
  direction: 'in' | 'out';
  startedAt: number;
  endedAt: number | null;
  /** Whether a session without an end is the one running now (otherwise: interrupted). */
  running: boolean;
  /** The bold part: the technician's name (in) or the computer's name (out). */
  name: string;
  /** Technician's session: its number on the server and the computer's ID. */
  sessionId?: number;
  hostId?: string;
  /** Technician's session: the label, or the computer's name, used to pre-fill "Rename". */
  label?: string;
}

function visitItems(): ActivityItem[] {
  return loadVisits().map((visit) => ({
    direction: 'in',
    startedAt: visit.startedAt,
    endedAt: visit.endedAt,
    running: visit.startedAt === visitStartedAt,
    name: visit.technician,
  }));
}

function technicianItems(): ActivityItem[] {
  return technicianHistory.map((entry, index) => ({
    direction: 'out',
    startedAt: entry.startedAt,
    endedAt: entry.endedAt,
    running: index === 0 && role === 'viewer',
    name: entry.label ?? entry.hostName ?? formatDeviceId(entry.hostId),
    sessionId: entry.id,
    hostId: entry.hostId,
    label: entry.label ?? entry.hostName ?? '',
  }));
}

function span(className: string, text = ''): HTMLSpanElement {
  const element = document.createElement('span');
  element.className = className;
  element.textContent = text;
  return element;
}

function activityLine(item: ActivityItem, withRename: boolean): HTMLLIElement {
  const li = document.createElement('li');
  li.className = `activity-item activity-item--${item.direction}`;
  li.append(span('activity-icon', item.direction === 'in' ? '↙' : '↗'));

  const text = span('activity-text');
  const line = span('activity-line');
  const name = document.createElement('strong');
  name.textContent = item.name;
  if (item.direction === 'in') line.append(name, t('history.tookControl'));
  else line.append(t('history.youHelped'), name);

  const now = Date.now();
  const meta = [formatWhen(item.startedAt, now, currentLanguage(), t)];
  if (item.endedAt !== null) meta.push(formatDuration(item.endedAt - item.startedAt, t));
  else meta.push(t(item.running ? 'history.running' : 'history.interrupted'));
  // A named computer also shows its ID, to check it against what the person read out.
  if (item.hostId && item.name !== formatDeviceId(item.hostId)) {
    meta.push(formatDeviceId(item.hostId).replaceAll(' ', '\u00a0')); // never split over 2 lines
  }
  text.append(line, span('activity-meta', meta.join(' · ')));
  li.append(text);

  if (withRename && item.sessionId !== undefined) {
    const sessionId = item.sessionId;
    const rename = document.createElement('button');
    rename.type = 'button';
    rename.className = 'link-button activity-rename';
    rename.textContent = t('history.rename');
    rename.addEventListener('click', () => {
      showRenameForm(li, sessionId, item.label ?? '');
    });
    li.append(rename);
  }
  return li;
}

/** Replaces a line by a small form to name the session ("Mrs Smith - printer"). */
function showRenameForm(li: HTMLLIElement, sessionId: number, label: string): void {
  const form = document.createElement('form');
  form.className = 'rename-form';
  const input = document.createElement('input');
  input.className = 'input';
  input.maxLength = 64;
  input.value = label;
  input.setAttribute('aria-label', t('history.rename'));
  const save = document.createElement('button');
  save.className = 'button';
  save.textContent = t('history.renameSave');
  form.append(input, save);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    // The server checks that this session is the technician's own, then sends the new history.
    signaling.send({ type: 'rename-session', id: sessionId, label: input.value.trim() });
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation(); // closes the form, not the whole panel
      renderHistory();
    }
  });
  li.replaceChildren(form);
  input.focus();
  input.select();
}

/** "Recent activity" corner, and the history panel. Called after every change. */
function renderHistory(): void {
  const visits = visitItems();
  const sessions = technicianItems();
  const recent = [...visits, ...sessions]
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, recentActivityCount());
  ui.activityList.replaceChildren(...recent.map((item) => activityLine(item, false)));
  ui.activityEmpty.hidden = recent.length > 0;
  ui.historyOpen.hidden = recent.length === 0;

  ui.historyTechnician.hidden = ui.accountBar.hidden;
  ui.historyTechnicianList.replaceChildren(...sessions.map((item) => activityLine(item, true)));
  ui.historyHostList.replaceChildren(...visits.map((item) => activityLine(item, false)));
  ui.historyHostEmpty.hidden = visits.length > 0;
  ui.historyClear.hidden = visits.length === 0 || role === 'host';
  renderFiles();
}

/** Only this computer's list: the technician's sessions are kept by the server. */
function clearVisits(): void {
  if (role === 'host') return; // the current session's line stays until it ends
  saveVisits([]);
}

// ---------- Settings (language and theme) ----------

function loadSettings(): Settings {
  try {
    return parseSettings(localStorage.getItem(SETTINGS_KEY));
  } catch {
    return { ...DEFAULT_SETTINGS }; // storage unavailable: defaults, the app still works
  }
}

function saveSettings(): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (error) {
    console.error('Could not save the settings', error);
  }
}

let settings = loadSettings();

/** Applies the settings right away: no restart needed. */
function applySettings(): void {
  setLanguage(settings.language); // translates the whole page again
  renderHistory(); // dates and durations are written in the language too
  window.remora.setTheme(settings.theme);
  ui.languageSelect.value = settings.language;
  ui.themeSelect.value = settings.theme;
  ui.serverUrl.value = settings.serverUrl;
}

function onSettingChange(): void {
  const language = ui.languageSelect.value;
  const theme = ui.themeSelect.value;
  // The values come from our own <select>, but are checked anyway before being saved.
  if (!isOneOf(LANGUAGE_CHOICES, language) || !isOneOf(THEME_CHOICES, theme)) return;
  settings = { ...settings, language, theme };
  saveSettings();
  applySettings();
}

/** The server the app connects to: the user's choice, otherwise the default one. */
function serverUrl(): string {
  return settings.serverUrl === '' ? DEFAULT_SERVER_URL : settings.serverUrl;
}

function onServerSubmit(event: SubmitEvent): void {
  event.preventDefault();
  const url = normalizeServerUrl(ui.serverUrl.value);
  if (url === null) {
    setText(ui.serverMessage, 'settings.serverInvalid');
    return;
  }
  // Changing server cuts the connection: never in the middle of a request or a session.
  if (role !== 'idle') {
    setText(ui.serverMessage, 'settings.serverBusy');
    return;
  }
  settings = { ...settings, serverUrl: url };
  saveSettings();
  ui.serverUrl.value = url;
  setText(ui.serverMessage, 'settings.serverSaved');
  // Logged in on the previous server only: the saved token stays tied to it.
  setAccount(null);
  signaling.setUrl(serverUrl());
}

// ---------- Wiring ----------

function onServerMessage(message: ServerMessage): void {
  switch (message.type) {
    case 'registered':
      ui.deviceId.textContent = formatDeviceId(message.id);
      break;
    case 'connect-request':
      onConnectRequest(message);
      break;
    case 'request-cancelled':
      closeConsent();
      break;
    case 'accepted':
      onAccepted(message.iceServers ?? [], message.hostName);
      break;
    case 'history':
      technicianHistory = message.entries;
      renderHistory();
      break;
    case 'rejected':
      onRejected(message.reason);
      break;
    case 'session-ended':
      endSession(false);
      break;
    case 'logged-in':
      onLoggedIn(message);
      break;
    case 'login-failed':
      onLoginFailed(message.reason);
      break;
    case 'signal':
      peer?.handleSignal(message.data).catch((error: unknown) => {
        console.error('Invalid WebRTC signal', error);
      });
      break;
  }
}

const signaling = new SignalingClient(serverUrl(), {
  onOnline() {
    setOnline(true);
    // With the device key, the server gives back the same ID as last time.
    void deviceKeyLoaded.then((deviceKey) => {
      signaling.send({ type: 'register-host', ...(deviceKey ? { deviceKey } : {}) });
    });
    void savedLoginLoaded.then(authenticateWithSavedLogin);
  },
  onOffline() {
    setOnline(false);
    closeConsent();
    endSession(false);
  },
  onMessage: onServerMessage,
});

element('brand-logo', HTMLImageElement).src = logoUrl;

for (const logo of document.querySelectorAll<HTMLImageElement>('.joint-logo')) {
  logo.src = logoUrl;
}

/** The keys of the emergency shortcut, drawn as keyboard keys (Ctrl, Alt, Q). */
function showKeys(target: HTMLElement): void {
  target.replaceChildren(
    ...EMERGENCY_KEYS.split('+').map((key) => {
      const kbd = document.createElement('kbd');
      kbd.textContent = key;
      return kbd;
    }),
  );
}
showKeys(element('shortcut-stop-keys', HTMLElement));

/*
 * F1 opens the list of keyboard shortcuts. Not while helping another computer: there, F1 is
 * a key like any other and goes to the remote computer.
 */
const shortcutsPanel = element('shortcuts-panel', HTMLElement);
document.addEventListener('keydown', (event) => {
  if (event.key !== 'F1' || role === 'viewer') return;
  event.preventDefault();
  shortcutsPanel.togglePopover();
});

/** Small windows show the two parts as simple cards, without the cut (see style.css). */
const smallWindow = window.matchMedia('(max-width: 860px), (max-height: 600px)');

/**
 * Home screen: cuts the big block and the technician's module along the same diagonal, and
 * puts the logo in the middle of the cut. Recomputed whenever the layout changes size.
 */
let stackedFormHeight = 0;

function layoutHome(): void {
  const hull = ui.home.querySelector<HTMLElement>('.hull');
  const module = ui.home.querySelector<HTMLElement>('.module');
  const moduleBody = ui.home.querySelector<HTMLElement>('.module-body');
  const joint = element('home-joint', HTMLElement);
  if (!hull || !module || !moduleBody) return;
  if (smallWindow.matches || ui.home.hidden || hull.offsetWidth === 0) {
    hull.style.removeProperty('clip-path');
    module.style.removeProperty('clip-path');
    module.classList.remove('module--compact');
    return;
  }
  const box = (target: HTMLElement): { x: number; y: number; width: number; height: number } => {
    const rect = target.getBoundingClientRect();
    return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
  };
  // Every line of the block's top content: the cut must pass below the ones it crosses.
  const blockContent: Edge[] = [...hull.querySelectorAll<HTMLElement>('.hull-top > *')].map(
    (child) => {
      const rect = child.getBoundingClientRect();
      return { right: rect.right, bottom: rect.bottom };
    },
  );
  const style = getComputedStyle(ui.home);
  const cutFor = (moduleContentHeight: number) =>
    computeCut({
      block: box(hull),
      module: box(module),
      gap: Number.parseFloat(style.getPropertyValue('--home-gap')) || 14,
      blockContent,
      moduleContentHeight,
      slope: 0.68,
      // Wide enough that the Copy and Change buttons never look stuck to the cut.
      margin: 26,
    });
  /*
   * Short window (or the session banner on top): the fields go side by side, so the form is
   * lower and the cut can pass under the ID. Decided from the height of the stacked form
   * (remembered while it is shown), so that the two layouts never take turns.
   */
  if (!module.classList.contains('module--compact')) stackedFormHeight = moduleBody.offsetHeight;
  // Also when the stacked form doesn't fit under the technician's name and the title.
  const moduleStyle = getComputedStyle(module);
  const needed =
    (module.querySelector<HTMLElement>('.module-top')?.offsetHeight ?? 0) +
    Number.parseFloat(moduleStyle.rowGap || '0') +
    stackedFormHeight +
    Number.parseFloat(moduleStyle.paddingTop) +
    Number.parseFloat(moduleStyle.paddingBottom);
  module.classList.toggle(
    'module--compact',
    cutFor(stackedFormHeight).cramped || needed > module.clientHeight,
  );
  const cut = cutFor(moduleBody.offsetHeight);
  hull.style.clipPath = cut.blockClip;
  module.style.clipPath = cut.moduleClip;
  // The technician's name sits on the module's top edge, right of the cut.
  module.style.setProperty('--cut-width', `${String(Math.round(cut.cutWidth))}px`);
  const homeRect = ui.home.getBoundingClientRect();
  joint.style.left = `${String(Math.round(cut.joint.x - homeRect.left))}px`;
  joint.style.top = `${String(Math.round(cut.joint.y - homeRect.top))}px`;
}
tallWindow.addEventListener('change', renderHistory);
const homeObserver = new ResizeObserver(layoutHome);
homeObserver.observe(ui.home);
for (const part of ui.home.querySelectorAll('.corner, .module-top, .module-body, .hull-top')) {
  homeObserver.observe(part);
}

/** Copies the ID (with its spaces, as shown) to give it by e-mail or chat. */
async function copyDeviceId(): Promise<void> {
  const id = ui.deviceId.textContent;
  if (!/\d/.test(id)) return;
  try {
    await navigator.clipboard.writeText(id);
    setText(ui.copyId, 'host.copied');
    setTimeout(() => {
      setText(ui.copyId, 'host.copy');
    }, 1_500);
  } catch {
    // Nothing to do: the ID stays on screen and can be read out.
  }
}
buildSystemKeys();
applySettings(); // also translates the page
setAccount(null); // until the saved login (if any) is accepted by the server
// Only Windows lets Remora share the computer's sound: say so only there.
setText(
  ui.consentSees,
  navigator.userAgent.includes('Windows') ? 'consent.seesWithSound' : 'consent.sees',
);
setText(ui.consentStop, 'consent.stop', { keys: EMERGENCY_KEYS });
renewPassword();
setControlAllowed(true); // initial label of the toggle button and badge
setClipboardAllowed(true);
setPasswordVisible(false);
setMuted(false);

element('new-password', HTMLElement).addEventListener('click', renewPassword);
ui.historyClear.addEventListener('click', clearVisits);
ui.copyId.addEventListener('click', () => {
  void copyDeviceId();
});
ui.connectForm.addEventListener('submit', onSubmit);
ui.loginForm.addEventListener('submit', onLoginSubmit);
ui.logoutButton.addEventListener('click', logout);
ui.languageSelect.addEventListener('change', onSettingChange);
ui.themeSelect.addEventListener('change', onSettingChange);
ui.serverUrl.placeholder = DEFAULT_SERVER_URL;
ui.serverForm.addEventListener('submit', onServerSubmit);
ui.cancelButton.addEventListener('click', cancelRequest);
ui.passwordVisibility.addEventListener('click', () => {
  setPasswordVisible(ui.targetPassword.type === 'password');
  // Back to the field, with the cursor at the end, to go on typing.
  ui.targetPassword.focus();
  const end = ui.targetPassword.value.length;
  ui.targetPassword.setSelectionRange(end, end);
});
element('consent-accept', HTMLElement).addEventListener('click', () => {
  answerConsent(true);
});
element('consent-decline', HTMLElement).addEventListener('click', () => {
  answerConsent(false);
});
// Escape key on the dialog = decline.
ui.consent.addEventListener('cancel', (event) => {
  event.preventDefault();
  answerConsent(false);
});
ui.controlToggle.addEventListener('click', toggleControl);
ui.clipboardToggle.addEventListener('click', toggleClipboard);
/** Viewer: sound of the remote computer. Muted by the button, level set by the slider. */
function setMuted(muted: boolean): void {
  ui.remoteVideo.muted = muted;
  ui.muteToggle.setAttribute('aria-pressed', String(muted));
  setLabel(ui.muteToggle, muted ? 'toolbar.unmute' : 'toolbar.mute');
}

ui.muteToggle.addEventListener('click', () => {
  setMuted(!ui.remoteVideo.muted);
});
ui.volume.addEventListener('input', () => {
  ui.remoteVideo.volume = Number(ui.volume.value) / 100;
  if (ui.remoteVideo.muted && ui.volume.value !== '0') setMuted(false);
});

ui.statsToggle.addEventListener('click', () => {
  ui.statsPanel.hidden = !ui.statsPanel.hidden;
  ui.statsToggle.setAttribute('aria-pressed', String(!ui.statsPanel.hidden));
});
ui.fullscreenToggle.addEventListener('click', toggleFullscreen);
// After a click on the toolbar, the keyboard goes back to the remote screen: otherwise the
// next keys would be typed into the button (Space would click it again).
ui.toolbar.addEventListener('click', () => {
  if (role === 'viewer') ui.remoteVideo.focus();
});
window.remora.onFullscreenChange(onFullscreenChange);
document.addEventListener(
  'keydown',
  (event) => {
    if (!isFullscreenShortcut(event)) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) toggleFullscreen();
  },
  { capture: true },
);
// The matching key release must not reach the remote device either.
document.addEventListener(
  'keyup',
  (event) => {
    if (role === 'viewer' && event.key === 'Enter' && event.ctrlKey && event.altKey) {
      event.preventDefault();
      event.stopPropagation();
    }
  },
  { capture: true },
);
captureViewerInput(
  ui.remoteVideo,
  (event) => {
    peer?.send(event);
  },
  () => role === 'viewer' && controlAllowed,
);
// Files: the button opens the system's file picker; a file can also be dropped on the screen.
ui.fileSend.addEventListener('click', () => {
  ui.fileInput.click();
});
ui.fileInput.addEventListener('change', () => {
  const file = ui.fileInput.files?.[0];
  ui.fileInput.value = ''; // the same file can be chosen again later
  if (file) offerFile(file);
});
for (const button of [ui.viewerFileAction, ui.hostFileAction]) {
  button.addEventListener('click', () => {
    fileAction?.();
  });
}
ui.hostFileSend.addEventListener('click', () => {
  ui.fileInput.click();
});
element('file-offer-accept', HTMLElement).addEventListener('click', () => {
  void answerFileOffer(true);
});
element('file-offer-decline', HTMLElement).addEventListener('click', () => {
  void answerFileOffer(false);
});
// Escape key on the dialog = decline.
ui.fileOffer.addEventListener('cancel', (event) => {
  event.preventDefault();
  void answerFileOffer(false);
});
// A file dropped anywhere else must not be opened by the window (it would replace the app).
for (const type of ['dragover', 'drop']) {
  document.addEventListener(type, (event) => {
    event.preventDefault();
  });
}
const screenArea = ui.remoteVideo.parentElement ?? ui.remoteVideo;
screenArea.addEventListener('dragover', (event) => {
  if (role !== 'viewer' || !filesAvailable || !event.dataTransfer) return;
  event.dataTransfer.dropEffect = 'copy';
  ui.dropHint.hidden = false;
});
screenArea.addEventListener('dragleave', (event) => {
  if (!(event.relatedTarget instanceof Node && screenArea.contains(event.relatedTarget))) {
    ui.dropHint.hidden = true;
  }
});
screenArea.addEventListener('drop', (event) => {
  ui.dropHint.hidden = true;
  const file = event.dataTransfer?.files[0];
  if (file) offerFile(file);
});
element('host-end', HTMLElement).addEventListener('click', () => {
  endSession(true, true);
});
element('viewer-end', HTMLElement).addEventListener('click', () => {
  endSession(true, true);
});

signaling.connect();
