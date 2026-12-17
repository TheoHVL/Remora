import { describe, expect, it } from 'vitest';
import { computeCut, type CutInput } from './home-shape.js';

/** Layout close to the real window (960 × 700): block on the left, module bottom right. */
const base: CutInput = {
  block: { x: 28, y: 70, width: 600, height: 600 },
  module: { x: 358, y: 250, width: 574, height: 420 },
  gap: 14,
  blockContent: [],
  moduleContentHeight: 200,
  slope: 0.68,
  margin: 12,
};

/** The polygon's points, as [x, y] pairs. */
function points(clip: string): [number, number][] {
  const inside = /polygon\((.*)\)/.exec(clip)?.[1] ?? '';
  return inside.split(', ').map((pair) => {
    const [x = '0', y = '0'] = pair.split(' ');
    return [Number.parseFloat(x), Number.parseFloat(y)];
  });
}

/** Distance from a point to the line through a and b. */
function distance(p: [number, number], a: [number, number], b: [number, number]): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  return Math.abs(dy * (p[0] - a[0]) - dx * (p[1] - a[1])) / Math.hypot(dx, dy);
}

describe('computeCut', () => {
  it('uses the preferred slope when nothing is in the way', () => {
    const cut = computeCut(base);
    // The module's corner is cut a gap beyond the block's right edge.
    expect(cut.cutWidth).toBe(628 - 358 + 14);
    expect(cut.cutHeight).toBeCloseTo(cut.cutWidth * 0.68, 5);
  });

  it('keeps the block exactly one gap away from the module', () => {
    const cut = computeCut(base);
    const a: [number, number] = [base.module.x, base.module.y + cut.cutHeight];
    const b: [number, number] = [base.module.x + cut.cutWidth, base.module.y];
    // Block points on its cut, back in page pixels.
    const [, , right, corner] = points(cut.blockClip).map(([x, y]): [number, number] => [
      x + base.block.x,
      y + base.block.y,
    ]);
    expect(distance(right ?? [0, 0], a, b)).toBeCloseTo(14, 1);
    expect(distance(corner ?? [0, 0], a, b)).toBeCloseTo(14, 1);
    // Its straight edge runs a gap left of the module.
    expect((corner ?? [0, 0])[0]).toBeCloseTo(base.module.x - 14, 1);
  });

  it('puts the logo in the middle of the gap', () => {
    const cut = computeCut(base);
    const a: [number, number] = [base.module.x, base.module.y + cut.cutHeight];
    const b: [number, number] = [base.module.x + cut.cutWidth, base.module.y];
    expect(distance([cut.joint.x, cut.joint.y], a, b)).toBeCloseTo(7, 1);
    expect(cut.joint.x).toBeGreaterThan(base.module.x - 14);
    expect(cut.joint.x).toBeLessThan(628);
  });

  it('goes lower to clear the block content that crosses the cut', () => {
    const free = computeCut(base);
    const blocked = computeCut({
      ...base,
      moduleContentHeight: 100,
      blockContent: [{ right: 450, bottom: 400 }],
    });
    expect(blocked.cutHeight).toBeGreaterThan(free.cutHeight);
    // The block's cut now passes at least `margin` below that content.
    const a: [number, number] = [base.module.x, base.module.y + blocked.cutHeight];
    const b: [number, number] = [base.module.x + blocked.cutWidth, base.module.y];
    const yAt450 = a[1] + ((b[1] - a[1]) * (450 - a[0])) / (b[0] - a[0]);
    const shift = (14 * Math.hypot(blocked.cutWidth, blocked.cutHeight)) / blocked.cutWidth;
    expect(yAt450 - shift).toBeGreaterThanOrEqual(400 + 12 - 0.5);
  });

  it('ignores content that stays left of the straight edge', () => {
    const cut = computeCut({ ...base, blockContent: [{ right: 300, bottom: 650 }] });
    expect(cut.cutHeight).toBeCloseTo(computeCut(base).cutHeight, 5);
  });

  it('never cuts into the module form, even if the block content suffers', () => {
    const cut = computeCut({ ...base, blockContent: [{ right: 600, bottom: 640 }] });
    expect(cut.cutHeight).toBeLessThanOrEqual(420 - 200 - 12);
    expect(cut.cramped).toBe(true);
  });

  it('is not cramped when the cut can clear everything', () => {
    expect(computeCut(base).cramped).toBe(false);
  });
});
