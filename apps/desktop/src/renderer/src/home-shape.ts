/**
 * Geometry of the home screen.
 *
 * The big block (this computer, "the shark") and the technician's module ("the remora") are
 * laid out by a CSS grid: the block covers the two left columns, the module the two right
 * columns of the bottom row. They overlap in the middle column, and a diagonal cut separates
 * them there: the module's top-left corner is cut off, and the block follows the same line a
 * gap further, then goes straight down along the module's left edge.
 *
 * Everything here works in page pixels and returns CSS `clip-path` polygons, in each
 * element's own pixels. No DOM access: the caller measures, this file computes.
 */

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Right and bottom edges of a piece of content that the cut must not touch. */
export interface Edge {
  right: number;
  bottom: number;
}

export interface CutInput {
  /** The big block (this computer). */
  block: Box;
  /** The technician's module. Its left edge is `gap` pixels right of the block's straight edge. */
  module: Box;
  /** Width of the empty strip between the two pieces. */
  gap: number;
  /** Content at the top of the block (title, ID, password): the cut passes below it. */
  blockContent: readonly Edge[];
  /** Height of the module's content, aligned at its bottom: the cut stays above it. */
  moduleContentHeight: number;
  /** Preferred steepness of the cut (height / width). */
  slope: number;
  /** Space kept between the cut and any content. */
  margin: number;
}

export interface Cut {
  /** `clip-path` of the block, in its own pixels. */
  blockClip: string;
  /** `clip-path` of the module, in its own pixels. */
  moduleClip: string;
  /** Width of the module's cut-off corner, along its top edge. */
  cutWidth: number;
  /** Height of the module's cut-off corner, along its left edge. */
  cutHeight: number;
  /** Centre of the logo that sits in the middle of the cut, in page pixels. */
  joint: { x: number; y: number };
  /** True when the module's form leaves too little room: the cut touches the block content. */
  cramped: boolean;
}

function px(value: number): string {
  return `${String(Math.round(value * 10) / 10)}px`;
}

function polygon(points: readonly (readonly [number, number])[]): string {
  return `polygon(${points.map(([x, y]) => `${px(x)} ${px(y)}`).join(', ')})`;
}

/**
 * The module's cut goes from (left, top + height) to (left + width, top). A parallel line at
 * `distance` pixels (measured at right angles) towards the top left is `distance × length /
 * width` pixels higher. This returns the y of that parallel line at a given x.
 */
function lineY(
  module: Box,
  cutWidth: number,
  cutHeight: number,
  distance: number,
  x: number,
): number {
  const length = Math.hypot(cutWidth, cutHeight);
  return module.y + cutHeight * (1 - (x - module.x) / cutWidth) - (distance * length) / cutWidth;
}

export function computeCut(input: CutInput): Cut {
  const { block, module, gap, margin } = input;
  const blockRight = block.x + block.width;
  const straightEdge = module.x - gap;
  // The module's corner is cut a gap beyond the block's right edge, so that both cuts are
  // complete lines.
  const cutWidth = Math.min(blockRight - module.x + gap, module.width);

  // Lowest the cut may go: above the module's content, which sits at the module's bottom.
  const maxHeight = Math.max(0, module.height - input.moduleContentHeight - margin);
  // Highest it may go: below the block's content wherever that content crosses the cut.
  let minHeight = 0;
  for (const edge of input.blockContent) {
    if (edge.right <= straightEdge) continue;
    const x = Math.min(edge.right, blockRight);
    // lineY grows with the cut's height: find the smallest height that clears this content.
    let low = 0;
    let high = module.height;
    for (let step = 0; step < 30; step += 1) {
      const middle = (low + high) / 2;
      if (lineY(module, cutWidth, middle, gap, x) >= edge.bottom + margin) high = middle;
      else low = middle;
    }
    minHeight = Math.max(minHeight, high);
  }
  // When both limits cannot be met, the module's form wins: it must stay usable.
  const cutHeight = Math.min(Math.max(cutWidth * input.slope, minHeight), maxHeight);

  // The block: its own cut ends on its right edge (or its top edge if the line is that high),
  // then the straight edge along the module goes down to the bottom.
  const rightY = lineY(module, cutWidth, cutHeight, gap, blockRight);
  const straightY = lineY(module, cutWidth, cutHeight, gap, straightEdge);
  const local = (x: number, y: number): [number, number] => [x - block.x, y - block.y];
  const top: [number, number][] =
    rightY >= block.y
      ? [local(blockRight, block.y), local(blockRight, rightY)]
      : [
          // The line leaves through the top edge: find where.
          local(
            module.x +
              cutWidth *
                (1 -
                  (block.y - module.y + (gap * Math.hypot(cutWidth, cutHeight)) / cutWidth) /
                    cutHeight),
            block.y,
          ),
        ];
  const blockClip = polygon([
    [0, 0],
    ...top,
    local(straightEdge, straightY),
    local(straightEdge, block.y + block.height),
    [0, block.height],
  ]);

  const moduleClip = polygon([
    [0, cutHeight],
    [cutWidth, 0],
    [module.width, 0],
    [module.width, module.height],
    [0, module.height],
  ]);

  // The logo sits on the middle line of the gap, halfway along the visible part of the cut.
  const jointX = (straightEdge + Math.min(blockRight, module.x + cutWidth)) / 2;
  const jointY = lineY(module, cutWidth, cutHeight, gap / 2, jointX);

  return {
    blockClip,
    moduleClip,
    cutWidth,
    cutHeight,
    joint: { x: jointX, y: jointY },
    cramped: minHeight > maxHeight,
  };
}
