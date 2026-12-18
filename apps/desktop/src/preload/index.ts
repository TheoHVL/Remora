import { contextBridge, ipcRenderer } from 'electron';
import type { RemoraApi } from './api.js';

/** Direct channel to the input process (see main/input-process.ts), set by the main process. */
let inputChannel: MessagePort | null = null;
ipcRenderer.on('input-channel', (event) => {
  inputChannel?.close();
  inputChannel = event.ports[0] ?? null;
});

/** The only bridge between the page and the system. */
const api: RemoraApi = {
  requestAttention(notification) {
    ipcRenderer.send('request-attention', notification);
  },
  clearAttention() {
    ipcRenderer.send('clear-attention');
  },
  setRemoteControl(enabled) {
    ipcRenderer.send('remote-control', enabled);
  },
  setHostSession(active) {
    return ipcRenderer.invoke('host-session', active) as Promise<boolean>;
  },
  getDeviceKey() {
    return ipcRenderer.invoke('device-key') as Promise<string>;
  },
  getHostName() {
    return ipcRenderer.invoke('host-name') as Promise<string>;
  },
  loadLogin() {
    return ipcRenderer.invoke('load-login') as Promise<{ serverUrl: string; token: string } | null>;
  },
  saveLogin(login) {
    return ipcRenderer.invoke('save-login', login) as Promise<void>;
  },
  setClipboardSync(enabled) {
    ipcRenderer.send('clipboard-sync', enabled);
  },
  onClipboardChange(listener) {
    ipcRenderer.on('clipboard-changed', (_event, text: unknown) => {
      if (typeof text === 'string') listener(text);
    });
  },
  writeClipboard(text) {
    ipcRenderer.send('write-clipboard', text);
  },
  onEmergencyStop(listener) {
    ipcRenderer.on('emergency-stop', () => {
      listener();
    });
  },
  sendInput(event) {
    // Not through ipcRenderer: the main process can be paused by Windows (see input-process.ts).
    inputChannel?.postMessage(event);
  },
  setFullscreen(enabled) {
    ipcRenderer.send('set-fullscreen', enabled);
  },
  setTheme(theme) {
    ipcRenderer.send('set-theme', theme);
  },
  toggleFullscreen() {
    ipcRenderer.send('toggle-fullscreen');
  },
  receiveFileStart(name, size) {
    return ipcRenderer.invoke('file-receive-start', name, size) as Promise<number | null>;
  },
  receiveFileChunk(handle, data) {
    ipcRenderer.send('file-receive-chunk', handle, data);
  },
  receiveFileEnd(handle) {
    return ipcRenderer.invoke('file-receive-end', handle) as Promise<string | null>;
  },
  receiveFileAbort(handle) {
    ipcRenderer.send('file-receive-abort', handle);
  },
  showReceivedFile(handle) {
    ipcRenderer.send('show-received-file', handle);
  },
  onFullscreenChange(listener) {
    ipcRenderer.on('fullscreen-changed', (_event, fullscreen: unknown) => {
      if (typeof fullscreen === 'boolean') listener(fullscreen);
    });
  },
};

contextBridge.exposeInMainWorld('remora', api);
