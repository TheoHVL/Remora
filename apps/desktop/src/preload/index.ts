import { contextBridge, ipcRenderer } from 'electron';
import type { RemoraApi } from './api.js';

/** The only bridge between the page and the system. Will grow with screen capture and input. */
const api: RemoraApi = {
  requestAttention() {
    ipcRenderer.send('request-attention');
  },
};

contextBridge.exposeInMainWorld('remora', api);
