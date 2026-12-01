const graphemes = new Intl.Segmenter();

/** Special keys: KeyboardEvent.key -> libnut key name. */
const NAMED_KEYS: Record<string, string> = {
  Enter: 'enter',
  Backspace: 'backspace',
  Tab: 'tab',
  Escape: 'escape',
  Delete: 'delete',
  Insert: 'insert',
  Home: 'home',
  End: 'end',
  PageUp: 'pageup',
  PageDown: 'pagedown',
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  CapsLock: 'caps_lock',
  NumLock: 'num_lock',
  ScrollLock: 'scroll_lock',
  PrintScreen: 'printscreen',
  ContextMenu: 'menu',
  AltGraph: 'right_alt',
};

/** Modifiers: the physical key tells the left and right versions apart. */
const MODIFIERS: Record<string, string> = {
  ShiftLeft: 'shift',
  ShiftRight: 'right_shift',
  ControlLeft: 'control',
  ControlRight: 'right_control',
  AltLeft: 'alt',
  AltRight: 'right_alt',
  MetaLeft: 'command',
  MetaRight: 'right_cmd',
};

/**
 * Translates a key pressed by the viewer into the name libnut expects, or `null` if the key
 * cannot be reproduced. Printable keys are sent as characters (not physical positions), so
 * an "a" typed on an AZERTY keyboard stays an "a" on a QWERTY host.
 */
export function toLibnutKey(event: { key: string; code: string }): string | null {
  const modifier = MODIFIERS[event.code];
  if (modifier) return modifier;

  const named = NAMED_KEYS[event.key];
  if (named) return named;

  const functionKey = /^F([1-9]|1[0-2])$/.exec(event.key);
  if (functionKey) return `f${functionKey[1] ?? ''}`;

  if (event.key === ' ') return 'space';
  // One printable character (one "grapheme", so "é" counts as one): letters in lower case,
  // Shift is already held if needed.
  if (Array.from(graphemes.segment(event.key)).length === 1) return event.key.toLowerCase();

  // Dead keys, media keys, unidentified keys...
  return null;
}
