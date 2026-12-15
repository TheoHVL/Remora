/**
 * Geometry of the home screen: a rectangle cut along its diagonal (top-right → bottom-left)
 * into two triangles, pulled apart by a gap of constant width, with rounded corners.
 *
 * The result is SVG path data in pixels. The same path is used twice: as the outline (SVG)
 * and as the CSS `clip-path: path(...)` of the glass, so both always match exactly.
 */

type Point = readonly [x: number, y: number];

export interface HomeShapeOptions {
  /** Width of the empty strip between the two triangles, in pixels. */
  gap: number;
  /** Radius of the square (90°) corners. */
  cornerRadius: number;
  /** Radius of the sharp (acute) corners, along the cut. */
  tipRadius: number;
  /** How far the glowing line in the gap stops before each end of the cut. */
  seamInset: number;
}

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface HomeShape {
  /** Top-left triangle: this computer. */
  host: string;
  /** Bottom-right triangle: remote computer. */
  viewer: string;
  /** Glowing line in the middle of the gap, from top-right to bottom-left. */
  seam: Segment;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Moves from `from` towards `to` by `distance` pixels. */
function towards(from: Point, to: Point, distance: number): Point {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const ratio = distance / length;
  return [from[0] + (to[0] - from[0]) * ratio, from[1] + (to[1] - from[1]) * ratio];
}

/**
 * Closed polygon whose corners are rounded with a quadratic curve: the straight edge stops
 * `radius` pixels before the corner, then the curve uses the corner itself as control point.
 */
export function roundedPolygon(points: readonly Point[], radii: readonly number[]): string {
  const parts: string[] = [];
  points.forEach((corner, index) => {
    const previous = points[(index + points.length - 1) % points.length] ?? corner;
    const next = points[(index + 1) % points.length] ?? corner;
    // Never more than half of an edge, or two curves would overlap.
    const radius = Math.min(
      radii[index] ?? 0,
      Math.hypot(previous[0] - corner[0], previous[1] - corner[1]) / 2,
      Math.hypot(next[0] - corner[0], next[1] - corner[1]) / 2,
    );
    const start = towards(corner, previous, radius);
    const end = towards(corner, next, radius);
    parts.push(
      `${index === 0 ? 'M' : 'L'}${round(start[0])} ${round(start[1])}`,
      `Q${round(corner[0])} ${round(corner[1])} ${round(end[0])} ${round(end[1])}`,
    );
  });
  return `${parts.join(' ')} Z`;
}

/**
 * The diagonal is the line x/W + y/H = 1. Each triangle stops half a gap away from it,
 * measured at right angles to the cut (so the gap has the same width all along).
 * Moving the line by `d` pixels at right angles moves its ends by d × diagonal / H on the
 * top and bottom edges, and by d × diagonal / W on the left and right edges.
 */
export function homeShape(width: number, height: number, options: HomeShapeOptions): HomeShape {
  const half = options.gap / 2;
  const diagonal = Math.hypot(width, height);
  const alongX = (half * diagonal) / height;
  const alongY = (half * diagonal) / width;
  const radii = [options.cornerRadius, options.tipRadius, options.tipRadius];
  // The line stops before the corners of the box, so it never closes them.
  const [x1, y1] = towards([width, 0], [0, height], options.seamInset);
  const [x2, y2] = towards([0, height], [width, 0], options.seamInset);
  return {
    seam: { x1: round(x1), y1: round(y1), x2: round(x2), y2: round(y2) },
    host: roundedPolygon(
      [
        [0, 0],
        [width - alongX, 0],
        [0, height - alongY],
      ],
      radii,
    ),
    viewer: roundedPolygon(
      [
        [width, height],
        [alongX, height],
        [width, alongY],
      ],
      radii,
    ),
  };
}
