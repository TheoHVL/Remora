import { describe, expect, it } from 'vitest';
import { toScreenPosition } from './video-coordinates.js';

// A 1000x500 element showing a 1920x1080 (16:9) video: 1000x562.5 would not fit,
// so the video is shown at 888.9x500 with black bars on the left and right.
const element = { left: 0, top: 0, width: 1000, height: 500 };
const video = { width: 1920, height: 1080 };

describe('toScreenPosition', () => {
  it('maps the center of the element to the center of the screen', () => {
    expect(toScreenPosition(element, video, { x: 500, y: 250 })).toEqual({ x: 0.5, y: 0.5 });
  });

  it('takes the black bars into account', () => {
    const shownWidth = 1920 * (500 / 1080);
    const left = (1000 - shownWidth) / 2;
    expect(toScreenPosition(element, video, { x: left, y: 0 })).toEqual({ x: 0, y: 0 });
  });

  it('ignores clicks on the black bars', () => {
    expect(toScreenPosition(element, video, { x: 10, y: 250 })).toBeNull();
  });

  it('handles an element that is not at the top-left of the window', () => {
    const moved = { ...element, left: 100, top: 50 };
    expect(toScreenPosition(moved, video, { x: 600, y: 300 })).toEqual({ x: 0.5, y: 0.5 });
  });

  it('returns null until the video size is known', () => {
    expect(toScreenPosition(element, { width: 0, height: 0 }, { x: 500, y: 250 })).toBeNull();
  });
});
