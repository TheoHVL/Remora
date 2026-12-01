import type { InputEvent } from '@remora/shared';
import { toScreenPosition } from './video-coordinates.js';

/** At most one mouse move every 16 ms (~60 per second): enough to look smooth. */
const MOVE_INTERVAL_MS = 16;
/** Pixels of wheel movement that make one "notch". */
const PIXELS_PER_NOTCH = 100;
const BUTTONS = ['left', 'middle', 'right'] as const;

/**
 * Captures the viewer's mouse and keyboard on the remote screen's <video> element.
 * `isEnabled` is checked for every event: nothing is sent while control is not allowed.
 */
export function captureViewerInput(
  video: HTMLVideoElement,
  send: (event: InputEvent) => void,
  isEnabled: () => boolean,
): void {
  let lastMove = 0;
  let wheelPixels = 0;
  const pressedKeys = new Map<string, string>(); // code -> key

  function position(event: MouseEvent): { x: number; y: number } | null {
    return toScreenPosition(
      video.getBoundingClientRect(),
      { width: video.videoWidth, height: video.videoHeight },
      { x: event.clientX, y: event.clientY },
    );
  }

  video.addEventListener('mousemove', (event) => {
    const now = performance.now();
    if (!isEnabled() || now - lastMove < MOVE_INTERVAL_MS) return;
    lastMove = now;
    const point = position(event);
    if (point) send({ type: 'mouse-move', ...point });
  });

  for (const type of ['mousedown', 'mouseup'] as const) {
    video.addEventListener(type, (event) => {
      event.preventDefault();
      video.focus(); // keyboard events go to the video once it has been clicked
      const button = BUTTONS[event.button];
      const point = position(event);
      if (!isEnabled() || !button || !point) return;
      send({ type: 'mouse-button', button, down: type === 'mousedown', ...point });
    });
  }

  video.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      if (!isEnabled()) return;
      wheelPixels +=
        event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? event.deltaY : event.deltaY * 40;
      const notches = Math.trunc(wheelPixels / PIXELS_PER_NOTCH);
      if (notches === 0) return;
      wheelPixels -= notches * PIXELS_PER_NOTCH;
      send({ type: 'mouse-wheel', dx: 0, dy: Math.max(-20, Math.min(20, notches)) });
    },
    { passive: false },
  );

  // The browser's own menu would hide the remote screen.
  video.addEventListener('contextmenu', (event) => {
    event.preventDefault();
  });

  for (const type of ['keydown', 'keyup'] as const) {
    video.addEventListener(type, (event) => {
      // Every key goes to the remote computer, not to Remora (Tab, F5, Ctrl+A...).
      event.preventDefault();
      if (!isEnabled()) return;
      const down = type === 'keydown';
      if (down) pressedKeys.set(event.code, event.key);
      else pressedKeys.delete(event.code);
      send({ type: 'key', down, key: event.key.slice(0, 32), code: event.code.slice(0, 32) });
    });
  }

  // Leaving the video (Alt+Tab, click elsewhere) while holding a key: the "key up" would
  // never be sent and the key would stay stuck on the remote computer. Release them all.
  video.addEventListener('blur', () => {
    for (const [code, key] of pressedKeys) {
      if (isEnabled()) send({ type: 'key', down: false, key, code });
    }
    pressedKeys.clear();
  });
}
