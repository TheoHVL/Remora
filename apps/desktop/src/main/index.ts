import { join } from 'node:path';
import { app, BrowserWindow, ipcMain, shell } from 'electron';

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

// A connection request arrived: make sure the user sees it, even if the window is minimized.
ipcMain.on('request-attention', (event) => {
  const window = BrowserWindow.fromWebContents(event.sender);
  if (!window) return;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
  // Some systems refuse to steal the focus: the flashing taskbar icon is the fallback.
  window.flashFrame(true);
});

void app.whenReady().then(() => {
  createWindow();

  // macOS: re-create a window when the dock icon is clicked.
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
