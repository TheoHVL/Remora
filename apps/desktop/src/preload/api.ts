/** What the preload exposes to the page as `window.remora`. Shared by both sides. */
export interface RemoraApi {
  /**
   * Brings the window to the front, flashes its taskbar icon and shows a system
   * notification (clicking it opens the window).
   */
  requestAttention(notification: { title: string; body: string }): void;
  /** Removes the notification and stops the flashing once the request is handled. */
  clearAttention(): void;
}
