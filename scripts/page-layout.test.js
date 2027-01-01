import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contentBounds, pageLayout } from '../src/scripts/core/page-layout.js';

test('blank pages stay intact, sparse text keeps a conservative margin', () => {
  const data = new Uint8ClampedArray(100 * 100 * 4).fill(255);
  const image = { data, width: 100, height: 100 };
  assert.equal(contentBounds(image), null);
  data[(50 * 100 + 50) * 4] = 0;
  const crop = contentBounds(image);
  assert.equal(crop.x, .2);
  assert.equal(crop.y, .2);
  assert.ok(crop.width >= .6 && crop.height >= .6);
  data[0] = 0;
  data[data.length - 2] = 0;
  assert.deepEqual(contentBounds(image), { x: 0, y: 0, width: 1, height: 1 });
});

test('cropped page fills the available width at device pixel density', () => {
  const page = { width: 600, height: 800 };
  const bounds = { x: .1, y: .1, width: .8, height: .8 };
  assert.deepEqual(pageLayout(page, bounds, 360, 2), {
    width: 720, height: 960, scale: 1.5, offsetX: -90, offsetY: -120,
  });
});

test('large zoom and unusually tall or wide pages respect both canvas limits', () => {
  for (const height of [10, 800, 20000]) {
    const layout = pageLayout({ width: 600, height }, null, 3300, 4);
    assert.ok(layout.width * layout.height <= 6_000_000);
    assert.ok(Math.max(layout.width, layout.height) <= 4096);
    assert.ok(Math.min(layout.width, layout.height) >= 1);
  }
});
