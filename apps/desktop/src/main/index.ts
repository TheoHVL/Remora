import { readFile, rm, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { hostname } from 'node:os';
import { join } from 'node:path';
import {
  app,
  BrowserWindow,
  clipboard,
  desktopCapturer,
  globalShortcut,
  safeStorage,
  ipcMain,
  Menu,
  Notification,
  screen,
  session,
  shell,
  MessageChannelMain,
  nativeTheme,
  utilityProcess,
  type UtilityProcess,
} from 'electron';
import { MAX_CLIPBOARD_TEXT, MAX_FILE_NAME_LENGTH } from '@remora/shared';
import type { InputProcessMessage } from './input-process.js';
import { ReceivedFiles } from './received-files.js';
// `?asset`: electron-vite copies the file next to the built app and gives its path.
import iconIco from '../../resources/icon.ico?asset';
import iconPng from '../../resources/icon.png?asset';

/**
 * Windows downscales the icon itself (title bar, taskbar): a .ico holds one hand-tuned image
 * per size (16, 24, 32, 48, 256 px), so the small ones stay readable.
 */
const appIcon = process.platform === 'win32' ? iconIco : iconPng;

// Name shown by the system (notifications, task manager) instead of "Electron".
app.setName('Remora');
// Windows: notifications are attributed to this identifier (otherwise to Electron).
if (process.platform === 'win32') app.setAppUserModelId('app.remora.desktop');

// The host shares its screen while its own window is covered or minimized. By default,
// Chromium then treats the page as hidden and slows it down (Windows detects covered windows
// by itself), which made the shared screen drop to 1-5 images per second. A remote desktop
// app must keep working at full speed in that state.
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
addToSwitchList('disable-features', 'CalculateNativeWinOcclusion');

/**
 * Adds a value to a comma-separated Chromium switch, keeping the values given on the command
 * line (e.g. `remora.exe --disable-features=X` to try a Chromium option while diagnosing).
 * Appending the switch again would replace them.
 */
function addToSwitchList(name: string, value: string): void {
  const current = app.commandLine.getSwitchValue(name);
  app.commandLine.appendSwitch(name, current ? `${current},${value}` : value);
}

/** The app's only window (null until created, or after it was closed). */
let mainWindow: BrowserWindow | null = null;

function createWindow(): void {
  const window = new BrowserWindow({
    width: 960,
    // Room for the home screen's two triangles, even under a Windows title bar.
    height: 700,
    minWidth: 720,
    minHeight: 520,
    title: 'Remora',
    icon: appIcon, // window and taskbar icon (Windows, Linux)
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      // The page has no access to Node.js: only what the preload exposes.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // On the host, Remora stays in the background while the user works in other windows.
      // Without this, the system lowers its priority and the shared screen becomes jerky.
      backgroundThrottling: false,
    },
  });

  mainWindow = window;
  window.on('closed', () => {
    mainWindow = null;
    setRemoteControl(false);
    watchClipboard(false);
    void receivedFiles.abortCurrent(); // an incomplete file is never left in Downloads
  });

  // Every (re)load of the page gets a fresh direct channel to the input process.
  window.webContents.on('did-finish-load', () => {
    connectInputChannel(window);
  });

  // Avoid a white flash: show the window once its content is ready.
  window.once('ready-to-show', () => {
    window.show();
  });

  // The page adapts its layout (floating toolbar) to the window's fullscreen state.
  window.on('enter-full-screen', () => {
    window.webContents.send('fullscreen-changed', true);
  });
  window.on('leave-full-screen', () => {
    window.webContents.send('fullscreen-changed', false);
  });

  // Stop flashing the taskbar icon once the user has looked at the window.
  window.on('focus', () => {
    window.flashFrame(false);
  });

  // Links open in the user's browser, never inside the app.
  window.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  // In development, electron-vite serves the page with hot reload.
  const devServerUrl = process.env.ELECTRON_RENDERER_URL;
  if (!app.isPackaged && devServerUrl) {
    void window.loadURL(devServerUrl);
  } else {
    void window.loadFile(join(import.meta.dirname, '../renderer/index.html'));
  }
}

function bringToFront(window: BrowserWindow): void {
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

/** Text received from the page: checked like any other untrusted input. */
function isShortText(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 200;
}

/** Notification of the pending request, closed as soon as the user has answered. */
let requestNotification: Notification | null = null;

// A connection request arrived: make sure the user sees it, even if the window is hidden.
ipcMain.on('request-attention', (event, notification: unknown) => {
  const window = mainWindow;
  // Only our own page may ask for this.
  if (!window || event.sender !== window.webContents) return;
  bringToFront(window);
  // Most systems refuse to let an app steal the focus: the flashing taskbar icon
  // and the system notification are the fallbacks.
  window.flashFrame(true);

  if (
    Notification.isSupported() &&
    typeof notification === 'object' &&
    notification !== null &&
    'title' in notification &&
    'body' in notification &&
    isShortText(notification.title) &&
    isShortText(notification.body)
  ) {
    requestNotification?.close();
    requestNotification = new Notification({
      title: notification.title,
      body: notification.body,
      // Stays on screen until the request is answered (closed by 'clear-attention').
      urgency: 'critical',
    });
    requestNotification.on('click', () => {
      bringToFront(window);
    });
    requestNotification.show();
  }
});

// The request was answered, cancelled or timed out: the notification is no longer relevant.
ipcMain.on('clear-attention', (event) => {
  const window = mainWindow;
  if (!window || event.sender !== window.webContents) return;
  window.flashFrame(false);
  requestNotification?.close();
  requestNotification = null;
});

/** Messages that act on this computer are only accepted from our own window. */
function isFromMainWindow(event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean {
  return mainWindow !== null && event.sender === mainWindow.webContents;
}

// Host: the computer's name, sent to the technician only once the user has accepted.
ipcMain.handle('host-name', (event): string => {
  if (!isFromMainWindow(event)) return '';
  return hostname().trim().slice(0, 64);
});

// Viewer: fullscreen of the whole window (see RemoraApi.setFullscreen for why not the page's).
ipcMain.on('set-fullscreen', (event, enabled: unknown) => {
  if (!isFromMainWindow(event) || typeof enabled !== 'boolean') return;
  mainWindow?.setFullScreen(enabled);
});

ipcMain.on('toggle-fullscreen', (event) => {
  if (!isFromMainWindow(event) || !mainWindow) return;
  mainWindow.setFullScreen(!mainWindow.isFullScreen());
});

// Theme chosen in the settings. Electron applies it everywhere: the page's CSS (through
// `prefers-color-scheme`) and what the system draws (title bar, scrollbars, menus).
ipcMain.on('set-theme', (event, theme: unknown) => {
  if (!isFromMainWindow(event)) return;
  if (theme === 'system' || theme === 'light' || theme === 'dark') nativeTheme.themeSource = theme;
});

// ---------- Mouse and keyboard simulation (separate process, see input-process.ts) ----------

let inputProcess: UtilityProcess | null = null;
/** Remembered so that a restarted input process gets the right state back. */
let remoteControlEnabled = false;

function startInputProcess(): UtilityProcess {
  const child = utilityProcess.fork(join(import.meta.dirname, 'input-process.js'), [], {
    serviceName: 'Remora input',
    stdio: 'inherit',
  });
  child.on('exit', () => {
    inputProcess = null;
    // Crashed: start it again and plug it back to the page.
    if (mainWindow) connectInputChannel(mainWindow);
  });
  child.postMessage({
    kind: 'enable',
    enabled: remoteControlEnabled,
  } satisfies InputProcessMessage);
  return child;
}

/** Plugs a direct channel between the page and the input process (main process not on it). */
function connectInputChannel(window: BrowserWindow): void {
  inputProcess ??= startInputProcess();
  const { port1, port2 } = new MessageChannelMain();
  inputProcess.postMessage({ kind: 'channel' } satisfies InputProcessMessage, [port2]);
  window.webContents.postMessage('input-channel', null, [port1]);
}

function setRemoteControl(enabled: boolean): void {
  remoteControlEnabled = enabled;
  inputProcess?.postMessage({ kind: 'enable', enabled } satisfies InputProcessMessage);
}

/**
 * Emergency disconnect: works even when the viewer holds the mouse, or when Remora is hidden
 * behind other windows. Registered only while this computer is shared, so that the keys stay
 * free for other apps the rest of the time.
 */
const EMERGENCY_SHORTCUT = 'CommandOrControl+Alt+Q';

function onEmergencyShortcut(): void {
  // Input is cut here first: it must not depend on the page answering.
  setRemoteControl(false);
  mainWindow?.webContents.send('emergency-stop');
}

// The host page says when this computer starts or stops being shared.
// Answers whether the shortcut works (another app may already use these keys).
ipcMain.handle('host-session', (event, active: unknown): boolean => {
  if (!isFromMainWindow(event) || typeof active !== 'boolean') return false;
  if (!active) {
    globalShortcut.unregister(EMERGENCY_SHORTCUT);
    return false;
  }
  return (
    globalShortcut.isRegistered(EMERGENCY_SHORTCUT) ||
    globalShortcut.register(EMERGENCY_SHORTCUT, onEmergencyShortcut)
  );
});

// The host page turns the viewer's control on or off (session start/end, view-only mode).
ipcMain.on('remote-control', (event, enabled: unknown) => {
  if (!isFromMainWindow(event) || typeof enabled !== 'boolean') return;
  setRemoteControl(enabled);
});

/**
 * Shared clipboard. The system has no "clipboard changed" event, so while a session shares
 * it, the clipboard is read twice a second and each new text is given to the page, which
 * sends it to the other computer.
 */
const CLIPBOARD_POLL_MS = 500;
let clipboardShared = false;
let clipboardTimer: ReturnType<typeof setInterval> | undefined;
/**
 * Last text seen or written: not sent again, so the two computers don't echo each other.
 * `null` = not known yet (the first read failed): the next text read is then only noted.
 */
let lastClipboardText: string | null = null;
/** Changes at each start/stop: a read that ends after a stop is ignored. */
let clipboardGeneration = 0;
/**
 * Changes when a write starts and when it ends. A read that overlaps a write may return the
 * old text: it is ignored, otherwise that old text would be sent back to the other computer.
 */
let clipboardWrites = 0;

/** `null` if the clipboard can't be read right now (e.g. another app holds it on Windows). */
function readClipboard(): Promise<string | null> {
  return clipboard.readText().catch(() => null);
}

function watchClipboard(enabled: boolean): void {
  clearInterval(clipboardTimer);
  clipboardTimer = undefined;
  clipboardShared = enabled;
  const generation = ++clipboardGeneration;
  if (!enabled) return;
  // Only what is copied from now on is shared, never what was already there (a password...).
  void readClipboard().then((initial) => {
    if (generation !== clipboardGeneration) return;
    lastClipboardText = initial;
    let reading = false;
    clipboardTimer = setInterval(() => {
      if (reading) return;
      reading = true;
      const writesBefore = clipboardWrites;
      void readClipboard()
        .then((text) => {
          if (generation !== clipboardGeneration || writesBefore !== clipboardWrites) return;
          if (text === null || text === lastClipboardText) return;
          // What was already copied before sharing started is never sent, even if it could
          // not be read at that moment.
          const isFirstRead = lastClipboardText === null;
          lastClipboardText = text;
          if (isFirstRead) return;
          if (text.length > 0 && text.length <= MAX_CLIPBOARD_TEXT) {
            mainWindow?.webContents.send('clipboard-changed', text);
          }
        })
        .finally(() => {
          reading = false;
        });
    }, CLIPBOARD_POLL_MS);
  });
}

// The page starts or stops sharing the clipboard (session start/end, host's choice).
ipcMain.on('clipboard-sync', (event, enabled: unknown) => {
  if (!isFromMainWindow(event) || typeof enabled !== 'boolean') return;
  watchClipboard(enabled);
});

// Text received from the other computer. Only written while the clipboard is shared.
ipcMain.on('write-clipboard', (event, text: unknown) => {
  if (!isFromMainWindow(event) || !clipboardShared) return;
  if (typeof text !== 'string' || text.length === 0 || text.length > MAX_CLIPBOARD_TEXT) return;
  lastClipboardText = text;
  clipboardWrites++;
  clipboard
    .writeText(text)
    .catch((error: unknown) => {
      console.error('Clipboard write failed', error);
    })
    .finally(() => {
      clipboardWrites++;
    });
});

/**
 * Technician login token, kept between launches. Encrypted with the system's keychain
 * (Windows DPAPI, macOS Keychain, Linux Secret Service) so that another program reading the
 * file can't reuse it. Saved with the server it belongs to: it is never sent to another one.
 */
const tokenFile = () => join(app.getPath('userData'), 'login-token.bin');

/**
 * Whether the system can really protect the token. On Linux without a keychain, Electron
 * falls back to a fixed key ("basic_text"): the token is then not written to disk at all.
 */
async function canEncrypt(): Promise<boolean> {
  if (!(await safeStorage.isAsyncEncryptionAvailable())) return false;
  return process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text';
}

interface SavedLogin {
  serverUrl: string;
  token: string;
}

ipcMain.handle('load-login', async (event): Promise<SavedLogin | null> => {
  if (!isFromMainWindow(event) || !(await canEncrypt())) return null;
  try {
    const { result } = await safeStorage.decryptStringAsync(await readFile(tokenFile()));
    const saved: unknown = JSON.parse(result);
    if (
      typeof saved === 'object' &&
      saved !== null &&
      'serverUrl' in saved &&
      'token' in saved &&
      typeof saved.serverUrl === 'string' &&
      typeof saved.token === 'string'
    ) {
      return { serverUrl: saved.serverUrl, token: saved.token };
    }
  } catch {
    // No saved login yet, or unreadable (e.g. keychain reset): the technician logs in again.
  }
  return null;
});

// `null` forgets the saved login (logout, expired token).
ipcMain.handle('save-login', async (event, login: unknown): Promise<void> => {
  if (!isFromMainWindow(event)) return;
  if (
    typeof login === 'object' &&
    login !== null &&
    'serverUrl' in login &&
    'token' in login &&
    typeof login.serverUrl === 'string' &&
    typeof login.token === 'string'
  ) {
    // Without a keychain, the token is not written to disk: only kept until the app closes.
    if (!(await canEncrypt())) return;
    const data = JSON.stringify({ serverUrl: login.serverUrl, token: login.token });
    await writeFile(tokenFile(), await safeStorage.encryptStringAsync(data), { mode: 0o600 });
  } else if (login === null) {
    await rm(tokenFile(), { force: true });
  }
});

/**
 * This computer's secret key: it proves to the server that this computer is the owner of its
 * ID, so that the ID stays the same between launches. Made on the first launch, encrypted
 * like the login token. Without a keychain it is only kept in memory: the ID then stays the
 * same until the app is closed (reconnections included).
 */
const deviceKeyFile = () => join(app.getPath('userData'), 'device-key.bin');
let deviceKey: Promise<string> | null = null;

async function loadOrCreateDeviceKey(): Promise<string> {
  const encrypt = await canEncrypt();
  if (encrypt) {
    try {
      const { result } = await safeStorage.decryptStringAsync(await readFile(deviceKeyFile()));
      if (/^[A-Za-z0-9_-]{43}$/.test(result)) return result;
    } catch {
      // First launch, or unreadable (e.g. keychain reset): a new key, so a new ID.
    }
  }
  const key = randomBytes(32).toString('base64url'); // 256 bits, 43 characters
  if (encrypt) {
    await writeFile(deviceKeyFile(), await safeStorage.encryptStringAsync(key), { mode: 0o600 });
  }
  return key;
}

ipcMain.handle('device-key', (event): Promise<string> | string => {
  if (!isFromMainWindow(event)) return '';
  // Made once: two calls at the same time never write two different keys.
  deviceKey ??= loadOrCreateDeviceKey();
  return deviceKey;
});

// ---------- Files received from the other computer (see received-files.ts) ----------

/**
 * The page only passes the name, the size and the data: where the file goes (the Downloads
 * folder) and its final name are decided here. The page only gets back the final name.
 */
const receivedFiles = new ReceivedFiles(() => app.getPath('downloads'));

ipcMain.handle(
  'file-receive-start',
  (event, name: unknown, size: unknown): Promise<number | null> | null => {
    if (!isFromMainWindow(event) || typeof name !== 'string' || typeof size !== 'number') {
      return null;
    }
    if (name.length === 0 || name.length > MAX_FILE_NAME_LENGTH) return null;
    return receivedFiles.start(name, size);
  },
);

ipcMain.on('file-receive-chunk', (event, handle: unknown, data: unknown) => {
  if (!isFromMainWindow(event) || typeof handle !== 'number') return;
  if (!(data instanceof Uint8Array)) return;
  receivedFiles.write(handle, data);
});

ipcMain.handle('file-receive-end', (event, handle: unknown): Promise<string | null> | null => {
  if (!isFromMainWindow(event) || typeof handle !== 'number') return null;
  return receivedFiles.finish(handle);
});

ipcMain.on('file-receive-abort', (event, handle: unknown) => {
  if (!isFromMainWindow(event) || typeof handle !== 'number') return;
  void receivedFiles.abort(handle);
});

// "Show": opens the Downloads folder with the received file selected.
ipcMain.on('show-received-file', (event, handle: unknown) => {
  if (!isFromMainWindow(event) || typeof handle !== 'number') return;
  const path = receivedFiles.savedPath(handle);
  if (path) shell.showItemInFolder(path);
});

void app.whenReady().then(() => {
  if (process.env.REMORA_DEBUG_INPUT === '1') {
    // Compared with libnut's screen size to detect display scaling issues.
    const display = screen.getPrimaryDisplay();
    console.log(
      '[input] Electron primary display',
      JSON.stringify(display.bounds),
      'scale',
      display.scaleFactor,
    );
  }
  // In the packaged app, no menu: its shortcuts (Ctrl+R reloads, Ctrl+W closes...) would
  // otherwise be triggered by the viewer's keyboard instead of being sent to the host.
  if (app.isPackaged) Menu.setApplicationMenu(null);

  // The page asks for the screen with getDisplayMedia(): share the primary screen.
  // (On Linux with Wayland, the system shows its own screen picker first.)
  session.defaultSession.setDisplayMediaRequestHandler(
    (request, callback) => {
      // The callback must ALWAYS be called: otherwise the page waits forever.
      desktopCapturer
        .getSources({ types: ['screen'] })
        .then((sources) => {
          const screen = sources[0];
          if (!screen) {
            console.error('Screen capture: no screen available');
            callback({});
            return;
          }
          // Sound of the whole computer ("loopback"): only Windows offers it to Electron.
          const audio = request.audioRequested && process.platform === 'win32';
          callback(audio ? { video: screen, audio: 'loopback' } : { video: screen });
        })
        .catch((error: unknown) => {
          console.error('Screen capture: could not list the screens', error);
          callback({});
        });
    },
    { useSystemPicker: true },
  );

  createWindow();

  // macOS: re-create a window when the dock icon is clicked.
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
