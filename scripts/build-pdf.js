import { copyFile, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';

// Use .js for the two ES modules so existing Nginx MIME maps also serve the worker.
export async function buildPdf(outputDir) {
  const root = 'node_modules/pdfjs-dist';
  const assets = [];
  async function copy(source, target = source) {
    const path = 'vendor/pdfjs/' + target;
    await copyFile(join(root, source), join(outputDir, path));
    assets.push(path);
  }

  await mkdir(join(outputDir, 'vendor/pdfjs'), { recursive: true });
  await copy('LICENSE');
  await copy('legacy/build/pdf.min.mjs', 'pdf.js');
  await copy('legacy/build/pdf.worker.min.mjs', 'pdf.worker.js');
  for (const dir of ['standard_fonts', 'cmaps', 'iccs', 'wasm']) {
    await mkdir(join(outputDir, 'vendor/pdfjs', dir), { recursive: true });
    const files = await readdir(join(root, dir));
    await Promise.all(files.filter(file => !file.startsWith('quickjs-')).map(file => copy(dir + '/' + file)));
  }
  return assets;
}
