import test from 'node:test';
import assert from 'node:assert/strict';
import { PageWindow } from '../src/scripts/core/page-window.js';

test('300 page turns retain only the current page and its available neighbors', async () => {
  const pages = new PageWindow();
  const live = new Set();
  let renders = 0;
  async function render(id, signal) {
    renders++;
    live.add(id);
    signal.addEventListener('abort', () => live.delete(id));
    return id;
  }
  for (let id = 1; id <= 300; id++) {
    assert.equal(await pages.show(id, 300, 'portrait', render), id);
    assert.deepEqual(live, new Set([id - 1, id, id + 1].filter(n => n >= 1 && n <= 300)));
  }
  assert.equal(renders, 300);
  pages.clear();
  assert.equal(live.size, 0);
});

test('a pending neighbor is reused and resizing releases all previous renders', async () => {
  const pages = new PageWindow();
  const pending = Promise.withResolvers();
  const signals = [];
  async function render(id, signal) {
    signals.push(signal);
    return id === 2 ? pending.promise : id;
  }
  await pages.show(1, 2, 'portrait', render);
  const next = pages.show(2, 2, 'portrait', render);
  pending.resolve(2);
  assert.equal(await next, 2);
  assert.equal(signals.length, 2);
  await pages.show(2, 2, 'landscape', render);
  assert.deepEqual(signals.map(signal => signal.aborted), [true, true, false, false]);
});

test('a failed preload can be retried on demand', async () => {
  const pages = new PageWindow();
  let attempts = 0;
  async function render(id) {
    if (id === 2 && !attempts++) throw new DOMException('Cancelled', 'AbortError');
    return id;
  }
  assert.equal(await pages.show(1, 2, 'fit', render), 1);
  assert.equal(await pages.show(2, 2, 'fit', render), 2);
  assert.equal(attempts, 2);
});
