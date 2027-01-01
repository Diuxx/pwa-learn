import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anchoredOffset, pinchZoom, stepZoom } from '../src/scripts/core/page-zoom.js';

test('pinch follows finger distance within the reader zoom limits', () => {
  assert.equal(pinchZoom(1, 154, 100), 1.54);
  assert.equal(pinchZoom(2, 25, 100), 1);
  assert.equal(pinchZoom(2, 400, 100), 3);
  assert.equal(pinchZoom(1.5, 100, 0), 1.5);
});

test('buttons step from intermediate pinch percentages', () => {
  assert.equal(stepZoom(1.62, 1), 2);
  assert.equal(stepZoom(1.62, -1), 1.5);
  assert.equal(stepZoom(2, -1), 1.5);
  assert.equal(stepZoom(3, 1), 3);
});

test('a moving pinch keeps the same document point under the fingers', () => {
  const offset = anchoredOffset(80, 120, 140, 2);
  assert.equal(offset, 260);
  assert.equal(anchoredOffset(offset, 140, 120, .5), 80);
});
