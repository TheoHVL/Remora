import { contextBridge, ipcRenderer } from 'electron';
import type { RemoraApi } from './api.js';

/** The only bridge between the page and the system.  */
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
  sendInput(event) {
    ipcRenderer.send('remote-input', event);
  },
};

contextBridge.exposeInMainWorld('remora', api);
