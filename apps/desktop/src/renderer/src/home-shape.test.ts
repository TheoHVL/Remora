import { describe, expect, it } from 'vitest';
import { homeShape, roundedPolygon } from './home-shape.js';

/** All the numbers of a path, as [x, y] pairs. */
function points(path: string): [number, number][] {
  const numbers = (path.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  const pairs: [number, number][] = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) {
    pairs.push([numbers[i] ?? 0, numbers[i + 1] ?? 0]);
  }
  return pairs;
}

/** Signed distance to the diagonal x/W + y/H = 1 (negative on the top-left side). */
function distanceToCut(point: [number, number], width: number, height: number): number {
  return ((point[0] / width + point[1] / height - 1) * width * height) / Math.hypot(width, height);
}

describe('roundedPolygon', () => {
  it('without radius, goes straight through the corners', () => {
    expect(
      roundedPolygon(
        [
          [0, 0],
          [10, 0],
          [0, 10],
        ],
        [0, 0, 0],
      ),
    ).toBe('M0 0 Q0 0 0 0 L10 0 Q10 0 10 0 L0 10 Q0 10 0 10 Z');
  });

  it('starts and ends each curve `radius` pixels away from the corner', () => {
    const path = roundedPolygon(
      [
        [0, 0],
        [100, 0],
        [100, 100],
        [0, 100],
      ],
      [10, 10, 10, 10],
    );
    expect(path.startsWith('M0 10 Q0 0 10 0 L90 0 Q100 0 100 10')).toBe(true);
  });

  it('never uses more than half of an edge', () => {
    const path = roundedPolygon(
      [
        [0, 0],
        [4, 0],
        [0, 4],
      ],
      [50, 50, 50],
    );
    expect(path.startsWith('M0 2 Q0 0 2 0')).toBe(true);
  });
});

describe('homeShape', () => {
  const width = 1200;
  const height = 700;
  const gap = 20;
  const shape = homeShape(width, height, { gap, cornerRadius: 0, tipRadius: 0, seamInset: 50 });

  it('keeps the host triangle half a gap above the cut', () => {
    const corners = points(shape.host).filter((p) => p[0] > 0 || p[1] > 0);
    for (const corner of corners) {
      expect(distanceToCut(corner, width, height)).toBeCloseTo(-gap / 2, 1);
    }
  });

  it('keeps the viewer triangle half a gap below the cut', () => {
    const corners = points(shape.viewer).filter((p) => p[0] < width || p[1] < height);
    for (const corner of corners) {
      expect(distanceToCut(corner, width, height)).toBeCloseTo(gap / 2, 1);
    }
  });

  it('puts the square corners in the corners of the box', () => {
    expect(shape.host.startsWith('M0 0')).toBe(true);
    expect(shape.viewer.startsWith(`M${String(width)} ${String(height)}`)).toBe(true);
  });

  it('stops the glowing line on the cut, before the corners of the box', () => {
    const { x1, y1, x2, y2 } = shape.seam;
    expect(distanceToCut([x1, y1], width, height)).toBeCloseTo(0, 1);
    expect(distanceToCut([x2, y2], width, height)).toBeCloseTo(0, 1);
    expect(Math.hypot(width - x1, y1)).toBeCloseTo(50, 1);
    expect(Math.hypot(x2, height - y2)).toBeCloseTo(50, 1);
  });
});
