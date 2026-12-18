import type { InputEvent } from '@remora/shared';
import type { TranslationKey } from './i18n.js';

/**
 * Keys that the technician's own system keeps for itself (Windows key, Alt+Tab...): they never
 * reach Remora, so they can't be typed for the remote computer. The toolbar's "Shortcuts" menu
 * sends them instead, as ordinary key events: the remote computer receives them exactly like
 * keys typed by the technician, and only while it allows control.
 *
 * Ctrl+Alt+Del is missing on purpose: Windows ignores it when a program simulates it (it
 * needs a system service), so the menu suggests Ctrl+Shift+Esc for the task manager.
 */

/** One key of a shortcut, as the browser names it (see toLibnutKey on the other side). */
interface ShortcutKey {
  key: string;
  code: string;
  /** Drawn on the key: a word to translate, or the key's own text. */
  label: TranslationKey | { text: string };
}

export interface SystemShortcut {
  id: string;
  description: TranslationKey;
  keys: readonly ShortcutKey[];
}

const WINDOWS: ShortcutKey = { key: 'Meta', code: 'MetaLeft', label: 'keys.win' };
const ALT: ShortcutKey = { key: 'Alt', code: 'AltLeft', label: { text: 'Alt' } };
const CONTROL: ShortcutKey = { key: 'Control', code: 'ControlLeft', label: { text: 'Ctrl' } };
const SHIFT: ShortcutKey = { key: 'Shift', code: 'ShiftLeft', label: 'keys.shift' };
const letter = (char: string): ShortcutKey => ({
  key: char.toLowerCase(),
  code: `Key${char}`,
  label: { text: char },
});

export const SYSTEM_SHORTCUTS: readonly SystemShortcut[] = [
  { id: 'start', description: 'systemKeys.start', keys: [WINDOWS] },
  { id: 'desktop', description: 'systemKeys.desktop', keys: [WINDOWS, letter('D')] },
  { id: 'explorer', description: 'systemKeys.explorer', keys: [WINDOWS, letter('E')] },
  { id: 'run', description: 'systemKeys.run', keys: [WINDOWS, letter('R')] },
  {
    id: 'switch',
    description: 'systemKeys.switch',
    keys: [ALT, { key: 'Tab', code: 'Tab', label: { text: 'Tab' } }],
  },
  {
    id: 'close',
    description: 'systemKeys.close',
    keys: [ALT, { key: 'F4', code: 'F4', label: { text: 'F4' } }],
  },
  {
    id: 'task-manager',
    description: 'systemKeys.taskManager',
    keys: [CONTROL, SHIFT, { key: 'Escape', code: 'Escape', label: 'keys.escape' }],
  },
  {
    id: 'screenshot',
    description: 'systemKeys.screenshot',
    keys: [{ key: 'PrintScreen', code: 'PrintScreen', label: 'keys.printScreen' }],
  },
];

/**
 * The key events of a shortcut: every key pressed in order (Ctrl, then Shift, then Esc),
 * then released in the reverse order, as a person would do it.
 */
export function shortcutEvents(keys: readonly ShortcutKey[]): InputEvent[] {
  const event = ({ key, code }: ShortcutKey, down: boolean): InputEvent => ({
    type: 'key',
    down,
    key,
    code,
  });
  return [
    ...keys.map((key) => event(key, true)),
    ...keys.toReversed().map((key) => event(key, false)),
  ];
}
