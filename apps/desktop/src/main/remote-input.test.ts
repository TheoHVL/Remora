import { describe, expect, it, vi } from 'vitest';
import { RemoteInput } from './remote-input.js';

function fakeLibnut() {
  return {
    moveMouse: vi.fn(),
    mouseToggle: vi.fn(),
    scrollMouse: vi.fn(),
    keyToggle: vi.fn(),
    getScreenSize: vi.fn(() => ({ width: 1001, height: 501 })),
    getMousePos: vi.fn(() => ({ x: 0, y: 0 })),
    setMouseDelay: vi.fn(),
    setKeyboardDelay: vi.fn(),
  };
}

const nextTick = () => new Promise((resolve) => setImmediate(resolve));

describe('RemoteInput', () => {
  it('does nothing while disabled', async () => {
    const libnut = fakeLibnut();
    const input = new RemoteInput(libnut);
    input.handle({ type: 'mouse-move', x: 0.5, y: 0.5 });
    input.handle({ type: 'key', down: true, key: 'a', code: 'KeyA' });
    await nextTick();
    expect(libnut.moveMouse).not.toHaveBeenCalled();
    expect(libnut.keyToggle).not.toHaveBeenCalled();
  });

  it('only applies the latest of several mouse moves', async () => {
    const libnut = fakeLibnut();
    const input = new RemoteInput(libnut);
    input.setEnabled(true);
    input.handle({ type: 'mouse-move', x: 0.1, y: 0.1 });
    input.handle({ type: 'mouse-move', x: 0.2, y: 0.2 });
    input.handle({ type: 'mouse-move', x: 0.5, y: 0.5 });
    await nextTick();
    expect(libnut.moveMouse).toHaveBeenCalledTimes(1);
    expect(libnut.moveMouse).toHaveBeenCalledWith(500, 250);
  });

  it('clicks at the position carried by the click itself', () => {
    const libnut = fakeLibnut();
    const input = new RemoteInput(libnut);
    input.setEnabled(true);
    input.handle({ type: 'mouse-move', x: 0.1, y: 0.1 });
    input.handle({ type: 'mouse-button', button: 'left', down: true, x: 1, y: 1 });
    expect(libnut.moveMouse).toHaveBeenLastCalledWith(1000, 500);
    expect(libnut.mouseToggle).toHaveBeenCalledWith('down', 'left');
  });

  it('releases what is still held down when disabled', () => {
    const libnut = fakeLibnut();
    const input = new RemoteInput(libnut);
    input.setEnabled(true);
    input.handle({ type: 'key', down: true, key: 'Control', code: 'ControlLeft' });
    input.handle({ type: 'mouse-button', button: 'right', down: true, x: 0, y: 0 });
    input.setEnabled(false);
    expect(libnut.keyToggle).toHaveBeenLastCalledWith('control', 'up');
    expect(libnut.mouseToggle).toHaveBeenLastCalledWith('up', 'right');
  });

  it('drops a pending move when disabled', async () => {
    const libnut = fakeLibnut();
    const input = new RemoteInput(libnut);
    input.setEnabled(true);
    input.handle({ type: 'mouse-move', x: 0.5, y: 0.5 });
    input.setEnabled(false);
    await nextTick();
    expect(libnut.moveMouse).not.toHaveBeenCalled();
  });
});
