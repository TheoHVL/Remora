import type { InputEvent } from '@remora/shared';

/** What the preload exposes to the page as `window.remora`. Shared by both sides. */
export interface RemoraApi {
  /**
   * Brings the window to the front, flashes its taskbar icon and shows a system
   * notification (clicking it opens the window).
   */
  requestAttention(notification: { title: string; body: string }): void;
  /** Removes the notification and stops the flashing once the request is handled. */
  clearAttention(): void;
  /** Host side: lets (or stops letting) the viewer's input act on this computer. */
  setRemoteControl(enabled: boolean): void;
  /**
   * Host side: this computer starts or stops being shared. While shared, the emergency
   * shortcut (Ctrl+Alt+Q, ⌘⌥Q on macOS) ends the session. Resolves to whether the
   * shortcut works (another app may already use these keys).
   */
  setHostSession(active: boolean): Promise<boolean>;
  /**
   * This computer's secret key, sent to the server so that it gives back the same ID at every
   * launch. Never shown, never sent to anyone else.
   */
  getDeviceKey(): Promise<string>;
  /**
   * Host side: this computer's name (e.g. "PC-ACCUEIL"), so the technician can tell their
   * sessions apart. Only sent once the user has accepted a session.
   */
  getHostName(): Promise<string>;
  /** Technician login saved at the last launch, with the server it belongs to. */
  loadLogin(): Promise<{ serverUrl: string; token: string } | null>;
  /** Saves the login token, encrypted by the system. `null` forgets it. */
  saveLogin(login: { serverUrl: string; token: string } | null): Promise<void>;
  /**
   * Starts or stops sharing the clipboard: while on, each text copied on this computer is
   * given to `onClipboardChange`, and `writeClipboard` is allowed.
   */
  setClipboardSync(enabled: boolean): void;
  /** Called with each new text copied on this computer while the clipboard is shared. */
  onClipboardChange(listener: (text: string) => void): void;
  /** Puts text received from the other computer in this computer's clipboard. */
  writeClipboard(text: string): void;
  /** Host side: called when the user pressed the emergency shortcut. */
  onEmergencyStop(listener: () => void): void;
  /** Host side: reproduces one mouse or keyboard event received from the viewer. */
  sendInput(event: InputEvent): void;
  /**
   * Puts the WINDOW in fullscreen (like F11), not just the page: the page's fullscreen is
   * always left with Escape, a key the viewer must be able to send to the remote computer.
   */
  setFullscreen(enabled: boolean): void;
  /** Enters or leaves fullscreen, decided from the window's real state. */
  toggleFullscreen(): void;
  /**
   * Light or dark theme for the whole app, including what the system draws (title bar,
   * menus). `system` follows the operating system's setting.
   */
  setTheme(theme: 'system' | 'light' | 'dark'): void;
  /**
   * Host side: starts saving a file sent by the technician, in the Downloads folder. Resolves
   * to the handle used by the next calls, or `null` if the file can't be written.
   */
  receiveFileStart(name: string, size: number): Promise<number | null>;
  /** Host side: the next part of the file, in order. */
  receiveFileChunk(handle: number, data: Uint8Array): void;
  /**
   * Host side: all the data was received. Resolves to the name the file was saved under (a
   * number is added if the name is taken), or `null` if it could not be saved.
   */
  receiveFileEnd(handle: number): Promise<string | null>;
  /** Host side: the transfer stopped before the end. What was written is deleted. */
  receiveFileAbort(handle: number): void;
  /** Host side: opens the folder of a received file, with the file selected. */
  showReceivedFile(handle: number): void;
  /** Called whenever the window enters or leaves fullscreen, whatever the cause. */
  onFullscreenChange(listener: (fullscreen: boolean) => void): void;
}
