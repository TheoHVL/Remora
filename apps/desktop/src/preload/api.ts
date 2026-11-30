/** What the preload exposes to the page as `window.remora`. Shared by both sides. */
export interface RemoraApi {
  /** Brings the window to the front and flashes its taskbar icon. */
  requestAttention(): void;
}
