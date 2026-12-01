/**
 * Converts a mouse position on the <video> element into a position on the remote screen,
 * from 0 to 1. The video keeps its proportions (object-fit: contain), so there may be black
 * bars around it: clicks on those bars return `null`.
 */
export function toScreenPosition(
  element: { left: number; top: number; width: number; height: number },
  video: { width: number; height: number },
  pointer: { x: number; y: number },
): { x: number; y: number } | null {
  if (video.width === 0 || video.height === 0) return null;

  const scale = Math.min(element.width / video.width, element.height / video.height);
  const shownWidth = video.width * scale;
  const shownHeight = video.height * scale;
  const offsetX = (element.width - shownWidth) / 2;
  const offsetY = (element.height - shownHeight) / 2;

  const x = (pointer.x - element.left - offsetX) / shownWidth;
  const y = (pointer.y - element.top - offsetY) / shownHeight;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  return { x, y };
}
