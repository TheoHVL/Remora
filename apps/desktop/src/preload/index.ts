import { contextBridge, ipcRenderer } from 'electron';
import type { RemoraApi } from './api.js';

/** The only bridge between the page and the system. Will grow with mouse and keyboard input. */
const api: RemoraApi = {
  requestAttention(notification) {
    ipcRenderer.send('request-attention', notification);
  },
  clearAttention() {
    ipcRenderer.send('clear-attention');
  },
};

contextBridge.exposeInMainWorld('remora', api);
