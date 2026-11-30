import type { RemoraApi } from '../../preload/api.js';

declare global {
  interface Window {
    /** Exposed by the preload script. */
    remora: RemoraApi;
  }
}
