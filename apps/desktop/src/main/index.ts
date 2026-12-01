import { join } from 'node:path';
import {
  app,
  BrowserWindow,
  desktopCapturer,
  ipcMain,
  Menu,
  Notification,
  screen,
  session,
  shell,
  utilityProcess,
  type UtilityProcess,
} from 'electron';
import { inputEventSchema } from '@remora/shared';
import type { InputProcessMessage } from './input-process.js';

// Name shown by the system (notifications, task manager) instead of "Electron".
app.setName('Remora');
// Windows: notifications are attributed to this identifier (otherwise to Electron).
if (process.platform === 'win32') app.setAppUserModelId('com.theohvl.remora');

/** The app's only window (null until created, or after it was closed). */
let mainWindow: BrowserWindow | null = null;

function createWindow(): void {
  const window = new BrowserWindow({
    width: 960,
    height: 640,
    minWidth: 720,
    minHeight: 520,
    title: 'Remora',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      // The page has no access to Node.js: only what the preload exposes.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow = window;
  window.on('closed', () => {
    mainWindow = null;
    setRemoteControl(false);
  });

  // Avoid a white flash: show the window once its content is ready.
  window.once('ready-to-show', () => {
    window.show();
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
function isFromMainWindow(event: Electron.IpcMainEvent): boolean {
  return mainWindow !== null && event.sender === mainWindow.webContents;
}

// ---------- Mouse and keyboard simulation (separate process, see input-process.ts) ----------

let inputProcess: UtilityProcess | null = null;
/** Remembered so that a restarted input process gets the right state back. */
let remoteControlEnabled = false;

function sendToInputProcess(message: InputProcessMessage): void {
  if (!inputProcess) {
    inputProcess = utilityProcess.fork(join(import.meta.dirname, 'input-process.js'), [], {
      serviceName: 'Remora input',
      stdio: 'inherit',
    });
    inputProcess.on('exit', () => {
      inputProcess = null; // started again on the next message if it crashed
    });
    if (message.kind !== 'enable') {
      inputProcess.postMessage({ kind: 'enable', enabled: remoteControlEnabled });
    }
  }
  inputProcess.postMessage(message);
}

function setRemoteControl(enabled: boolean): void {
  remoteControlEnabled = enabled;
  // No need to start the process just to disable it.
  if (enabled || inputProcess) sendToInputProcess({ kind: 'enable', enabled });
}

// The host page turns the viewer's control on or off (session start/end, view-only mode).
ipcMain.on('remote-control', (event, enabled: unknown) => {
  if (!isFromMainWindow(event) || typeof enabled !== 'boolean') return;
  setRemoteControl(enabled);
});

// One mouse or keyboard event from the viewer: validated again here, the last line of defence.
ipcMain.on('remote-input', (event, input: unknown) => {
  if (!isFromMainWindow(event) || !remoteControlEnabled) return;
  const result = inputEventSchema.safeParse(input);
  if (result.success) sendToInputProcess({ kind: 'input', event: result.data });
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
    (_request, callback) => {
      // The callback must ALWAYS be called: otherwise the page waits forever.
      desktopCapturer
        .getSources({ types: ['screen'] })
        .then((sources) => {
          const screen = sources[0];
          if (!screen) console.error('Screen capture: no screen available');
          callback(screen ? { video: screen } : {});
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

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
