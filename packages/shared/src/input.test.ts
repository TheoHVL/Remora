import { describe, expect, it } from 'vitest';
import { parseHostEvent, parseInputEvent } from './input.js';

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
