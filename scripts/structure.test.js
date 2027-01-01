import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { writeWorker } from './build-offline.js';

test('site and manifest use the same Learn identity and PNG dimensions', async () => {
  const site = JSON.parse(await readFile('_data/site.json', 'utf8'));
  const manifest = JSON.parse(await readFile('src/manifest.json', 'utf8'));
  assert.equal(manifest.name, site.name);
  assert.equal(manifest.scope, './');
  assert.deepEqual(manifest.icons.map(icon => icon.sizes), ['192x192', '512x512']);
  for (const icon of manifest.icons) {
    const png = await readFile(join('src', icon.src));
    assert.equal(icon.sizes, `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`);
  }
});

test('public cache version tracks content and rejects missing files', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'learn-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const files = ['index.html'];
  await assert.rejects(writeWorker(dir, files), { code: 'ENOENT' });
  await writeFile(join(dir, files[0]), 'Learn');
  const first = await writeWorker(dir, files);
  assert.deepEqual(await writeWorker(dir, files), first);
  await writeFile(join(dir, files[0]), 'Updated');
  assert.notEqual((await writeWorker(dir, files)).version, first.version);
});
