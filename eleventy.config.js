import { buildPdf } from './scripts/build-pdf.js';
import { buildWebAwesome } from './scripts/build-webawesome.js';
import { generateServiceWorker } from './scripts/build-offline.js';

export default function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy({ 'src/styles': 'styles' });
  eleventyConfig.addPassthroughCopy({ 'src/scripts': 'scripts' }, { filter: path => !path.endsWith('.gitkeep') });
  eleventyConfig.addPassthroughCopy({ 'src/assets': 'assets' });
  eleventyConfig.addPassthroughCopy({ 'src/manifest.json': 'manifest.json' });
  eleventyConfig.addPassthroughCopy({ 'src/nicolabz-design-system': 'nicolabz' });
  eleventyConfig.ignores.add('scripts/**');
  let vendorFiles = [];
  eleventyConfig.on('eleventy.before', async ({ directories, outputMode }) => {
    if (outputMode !== 'fs') return;
    vendorFiles = [...await buildWebAwesome(directories.output), ...await buildPdf(directories.output)];
  });
  eleventyConfig.on('eleventy.after', async ({ directories, outputMode, runMode }) => {
    if (outputMode === 'fs' && runMode === 'build') {
      await generateServiceWorker(directories.output, vendorFiles);
    }
  });
  eleventyConfig.ignores.add('docs/**');
  eleventyConfig.ignores.add('content/**');
  return {
    dir: { input: '.', output: 'dist', includes: '_includes', data: '_data' },
    templateFormats: ['html', 'njk'],
    htmlTemplateEngine: 'njk'
  };
}
