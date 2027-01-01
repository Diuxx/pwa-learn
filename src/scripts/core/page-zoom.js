const levels = [1, 1.25, 1.5, 2, 2.5, 3];
export const minZoom = levels[0];
export const maxZoom = levels.at(-1);

export function stepZoom(zoom, direction) {
  return direction > 0
    ? levels.find(level => level > zoom) ?? maxZoom
    : levels.findLast(level => level < zoom) ?? minZoom;
}

export function pinchZoom(initial, distance, initialDistance) {
  if (initialDistance <= 0) return initial;
  const zoom = Math.round(initial * distance / initialDistance * 100) / 100;
  return Math.min(maxZoom, Math.max(minZoom, zoom));
}

// Keep the same point on the PDF under the moving midpoint of both fingers.
export function anchoredOffset(initialOffset, initialCenter, center, ratio) {
  return (initialOffset + initialCenter) * ratio - center;
}
