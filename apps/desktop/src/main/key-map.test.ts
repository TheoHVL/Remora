import { describe, expect, it } from 'vitest';
import { toLibnutKey } from './key-map.js';

describe('toLibnutKey', () => {
  it('sends letters as lower-case characters', () => {
    expect(toLibnutKey({ key: 'a', code: 'KeyQ' })).toBe('a');
    expect(toLibnutKey({ key: 'A', code: 'KeyQ' })).toBe('a');
  });

  it('keeps digits and symbols as characters', () => {
    expect(toLibnutKey({ key: '1', code: 'Digit1' })).toBe('1');
    expect(toLibnutKey({ key: '&', code: 'Digit1' })).toBe('&');
  });

  it('tells left and right modifiers apart', () => {
    expect(toLibnutKey({ key: 'Shift', code: 'ShiftLeft' })).toBe('shift');
    expect(toLibnutKey({ key: 'Control', code: 'ControlRight' })).toBe('right_control');
  });

  it('maps special keys and function keys', () => {
    expect(toLibnutKey({ key: 'Enter', code: 'Enter' })).toBe('enter');
    expect(toLibnutKey({ key: 'ArrowLeft', code: 'ArrowLeft' })).toBe('left');
    expect(toLibnutKey({ key: ' ', code: 'Space' })).toBe('space');
    expect(toLibnutKey({ key: 'F5', code: 'F5' })).toBe('f5');
  });

  it('ignores keys that cannot be reproduced', () => {
    expect(toLibnutKey({ key: 'Dead', code: 'BracketLeft' })).toBeNull();
    expect(toLibnutKey({ key: 'AudioVolumeUp', code: 'AudioVolumeUp' })).toBeNull();
  });

  it("reproduces every key of the toolbar's system shortcuts", () => {
    const keys = [
      { key: 'Meta', code: 'MetaLeft', expected: 'command' }, // Windows key, or Super on Linux
      { key: 'Alt', code: 'AltLeft', expected: 'alt' },
      { key: 'Control', code: 'ControlLeft', expected: 'control' },
      { key: 'Shift', code: 'ShiftLeft', expected: 'shift' },
      { key: 'Tab', code: 'Tab', expected: 'tab' },
      { key: 'F4', code: 'F4', expected: 'f4' },
      { key: 'Escape', code: 'Escape', expected: 'escape' },
      { key: 'PrintScreen', code: 'PrintScreen', expected: 'printscreen' },
      { key: 'd', code: 'KeyD', expected: 'd' },
    ];
    for (const { expected, ...key } of keys) expect(toLibnutKey(key)).toBe(expected);
  });
});
