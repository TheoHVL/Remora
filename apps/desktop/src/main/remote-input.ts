import { createRequire } from 'node:module';
import type { InputEvent } from '@remora/shared';
import { toLibnutKey } from './key-map.js';

/** The part of libnut (native mouse and keyboard simulation) that Remora uses. */
interface Libnut {
  moveMouse(x: number, y: number): void;
  mouseToggle(state: 'down' | 'up', button: 'left' | 'middle' | 'right'): void;
  scrollMouse(x: number, y: number): void;
  keyToggle(key: string, state: 'down' | 'up'): void;
  getScreenSize(): { width: number; height: number };
  getMousePos(): { x: number; y: number };
}

/** Loads the native module built for this operating system, or `null` if it is unavailable. */
function loadLibnut(): Libnut | null {
  const require = createRequire(import.meta.url);
  const name =
    process.platform === 'win32' ? 'win32' : process.platform === 'darwin' ? 'darwin' : 'linux';
  try {
    return require(`@nut-tree-fork/libnut-${name}`) as Libnut;
  } catch (error) {
    console.error('Remote input: could not load libnut', error);
    return null;
  }
}

/** REMORA_DEBUG_INPUT=1: logs every event and where it lands, to diagnose offsets. */
const DEBUG = process.env.REMORA_DEBUG_INPUT === '1';

/**
 * Reproduces the viewer's mouse and keyboard on this computer.
 * Does nothing unless enabled: the page enables it only while the host lets the viewer control.
 */
export class RemoteInput {
  private readonly libnut = loadLibnut();
  private enabled = false;
  private readonly pressedKeys = new Set<string>();
  private readonly pressedButtons = new Set<'left' | 'middle' | 'right'>();

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.releaseAll();
  }

  handle(event: InputEvent): void {
    const libnut = this.libnut;
    if (!this.enabled || !libnut) return;
    if (DEBUG && event.type !== 'mouse-move') console.log('[input]', JSON.stringify(event));

    try {
      switch (event.type) {
        case 'mouse-move':
          this.moveTo(libnut, event.x, event.y);
          break;

        case 'mouse-button':
          this.moveTo(libnut, event.x, event.y);
          libnut.mouseToggle(event.down ? 'down' : 'up', event.button);
          if (event.down) this.pressedButtons.add(event.button);
          else this.pressedButtons.delete(event.button);
          break;

        case 'mouse-wheel':
          // libnut: positive y scrolls up, the browser's positive delta means down.
          libnut.scrollMouse(event.dx, -event.dy);
          break;

        case 'key': {
          const key = toLibnutKey(event);
          if (!key) return;
          libnut.keyToggle(key, event.down ? 'down' : 'up');
          if (event.down) this.pressedKeys.add(key);
          else this.pressedKeys.delete(key);
          break;
        }
      }
    } catch (error) {
      // An unknown key or a refused action must never crash the app.
      console.error('Remote input: action failed', event.type, error);
    }
  }

  /**
   * Releases everything still held down. Without this, a Ctrl or a mouse button pressed by
   * the viewer when the session ends would stay "stuck" on this computer.
   */
  releaseAll(): void {
    const libnut = this.libnut;
    if (!libnut) return;
    for (const key of this.pressedKeys) {
      try {
        libnut.keyToggle(key, 'up');
      } catch {
        // Already released.
      }
    }
    for (const button of this.pressedButtons) {
      try {
        libnut.mouseToggle('up', button);
      } catch {
        // Already released.
      }
    }
    this.pressedKeys.clear();
    this.pressedButtons.clear();
  }

  private moveTo(libnut: Libnut, x: number, y: number): void {
    const screen = libnut.getScreenSize();
    const target = {
      x: Math.round(x * (screen.width - 1)),
      y: Math.round(y * (screen.height - 1)),
    };
    libnut.moveMouse(target.x, target.y);
    if (DEBUG) {
      const actual = libnut.getMousePos();
      console.log(
        `[input] move ${x.toFixed(3)},${y.toFixed(3)} -> target ${target.x},${target.y}` +
          ` | actual ${actual.x},${actual.y} | libnut screen ${screen.width}x${screen.height}`,
      );
    }
  }
}
