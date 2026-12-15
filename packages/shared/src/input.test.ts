import { describe, expect, it } from 'vitest';
import {
  MAX_CLIPBOARD_TEXT,
  parseHostEvent,
  parseInputEvent,
  parseViewerMessage,
} from './input.js';

const json = (value: unknown) => JSON.stringify(value);

describe('parseInputEvent', () => {
  it('accepts a mouse move inside the screen', () => {
    expect(parseInputEvent(json({ type: 'mouse-move', x: 0.5, y: 1 }))).toEqual({
      type: 'mouse-move',
      x: 0.5,
      y: 1,
    });
  });

  it('rejects coordinates outside the screen', () => {
    expect(parseInputEvent(json({ type: 'mouse-move', x: 1.5, y: 0 }))).toBeNull();
    expect(parseInputEvent(json({ type: 'mouse-move', x: -0.1, y: 0 }))).toBeNull();
  });

  it('accepts a mouse button and rejects an unknown one', () => {
    const click = { type: 'mouse-button', button: 'left', down: true, x: 0, y: 0 };
    expect(parseInputEvent(json(click))?.type).toBe('mouse-button');
    expect(parseInputEvent(json({ ...click, button: 'side' }))).toBeNull();
  });

  it('limits the wheel to a few notches at a time', () => {
    expect(parseInputEvent(json({ type: 'mouse-wheel', dx: 0, dy: 3 }))?.type).toBe('mouse-wheel');
    expect(parseInputEvent(json({ type: 'mouse-wheel', dx: 0, dy: 500 }))).toBeNull();
  });

  it('accepts a key and rejects an oversized one', () => {
    expect(parseInputEvent(json({ type: 'key', down: true, key: 'a', code: 'KeyA' }))?.type).toBe(
      'key',
    );
    expect(
      parseInputEvent(json({ type: 'key', down: true, key: 'x'.repeat(33), code: 'KeyA' })),
    ).toBeNull();
  });

  it('rejects anything that is not a JSON string', () => {
    expect(parseInputEvent('{broken')).toBeNull();
    expect(parseInputEvent(new ArrayBuffer(4))).toBeNull();
  });
});

describe('parseHostEvent', () => {
  it('accepts the control mode', () => {
    expect(parseHostEvent(json({ type: 'control-mode', allowed: false }))).toEqual({
      type: 'control-mode',
      allowed: false,
    });
  });

  it('accepts the encoder statistics', () => {
    const event = { type: 'encoder-stats', encoder: 'libvpx', limitation: 'cpu', captureFps: 12 };
    expect(parseHostEvent(json(event))).toEqual(event);
  });

  it('rejects an unknown limitation', () => {
    expect(
      parseHostEvent(
        json({ type: 'encoder-stats', encoder: null, limitation: 'gpu', captureFps: null }),
      ),
    ).toBeNull();
  });
});

describe('clipboard messages', () => {
  const clipboard = (text: string) => json({ type: 'clipboard', text });

  it('accepts copied text in both directions', () => {
    expect(parseViewerMessage(clipboard('ping 8.8.8.8'))).toEqual({
      type: 'clipboard',
      text: 'ping 8.8.8.8',
    });
    expect(parseHostEvent(clipboard('C:\\Users'))?.type).toBe('clipboard');
  });

  it('rejects empty or too long text', () => {
    expect(parseViewerMessage(clipboard(''))).toBeNull();
    expect(parseViewerMessage(clipboard('a'.repeat(MAX_CLIPBOARD_TEXT + 1)))).toBeNull();
  });

  it('never lets clipboard text through as an input event', () => {
    expect(parseInputEvent(clipboard('text'))).toBeNull();
  });

  it('still accepts mouse and keyboard from the viewer', () => {
    expect(parseViewerMessage(json({ type: 'mouse-move', x: 0, y: 0 }))?.type).toBe('mouse-move');
  });

  it('tells the viewer whether the clipboard is shared', () => {
    expect(parseHostEvent(json({ type: 'clipboard-mode', allowed: false }))).toEqual({
      type: 'clipboard-mode',
      allowed: false,
    });
  });
});
