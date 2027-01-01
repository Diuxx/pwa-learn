const MAX_PIXELS = 6_000_000;
const MAX_SIDE = 4096;

// Work on a small preview. Keep a safety margin and never remove more than
// one fifth per edge, even on a nearly empty page.
export function contentBounds({ data, width, height }) {
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i + 3] < 32 || Math.min(data[i], data[i + 1], data[i + 2]) >= 235) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return null;
  const inset = (pixels, size) => Math.max(0, Math.min(.2, pixels / size - .02));
  const x = inset(left, width);
  const y = inset(top, height);
  return {
    x, y,
    width: 1 - x - inset(width - right - 1, width),
    height: 1 - y - inset(height - bottom - 1, height),
  };
}

export function pageLayout(page, bounds, width, density) {
  const crop = bounds ?? { x: 0, y: 0, width: 1, height: 1 };
  const height = width * (page.height * crop.height) / (page.width * crop.width);
  const ratio = Math.min(density, Math.sqrt(MAX_PIXELS / (width * height)), MAX_SIDE / Math.max(width, height));
  const scale = width * ratio / (page.width * crop.width);
  return {
    scale,
    width: Math.max(1, Math.floor(width * ratio)),
    height: Math.max(1, Math.floor(height * ratio)),
    offsetX: -crop.x * page.width * scale,
    offsetY: -crop.y * page.height * scale,
  };
}
