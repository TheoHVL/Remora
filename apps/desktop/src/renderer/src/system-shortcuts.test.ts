import { parseInputEvent } from '@remora/shared';
import { describe, expect, it } from 'vitest';
import { shortcutEvents, SYSTEM_SHORTCUTS } from './system-shortcuts.js';

describe('shortcutEvents', () => {
  it('presses the keys in order, then releases them in reverse', () => {
    const taskManager = SYSTEM_SHORTCUTS.find((shortcut) => shortcut.id === 'task-manager');
    const events = shortcutEvents(taskManager?.keys ?? []).map((event) =>
      event.type === 'key' ? `${event.down ? '+' : '-'}${event.key}` : event.type,
    );
    expect(events).toEqual(['+Control', '+Shift', '+Escape', '-Escape', '-Shift', '-Control']);
  });

  it('only makes key events the remote computer accepts', () => {
    for (const shortcut of SYSTEM_SHORTCUTS) {
      for (const event of shortcutEvents(shortcut.keys)) {
        expect(parseInputEvent(JSON.stringify(event))).toEqual(event);
      }
    }
  });

  it('never offers Ctrl+Alt+Del, which Windows ignores from a program', () => {
    for (const shortcut of SYSTEM_SHORTCUTS) {
      const keys = shortcut.keys.map((key) => key.key);
      expect(keys.includes('Control') && keys.includes('Alt') && keys.includes('Delete')).toBe(
        false,
      );
    }
  });
});
