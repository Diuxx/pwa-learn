# Learn handoff

P0 provides a local PDF reading session. There is no library, persistence,
authentication, synchronization or document upload.

- `src/scripts/ui/reader.js` handles file selection, navigation, zoom and resize.
  `src/scripts/services/pdf-reader.js` owns the PDF.js worker and page lifecycle.
  `src/scripts/core/page-layout.js` computes crop bounds and canvas dimensions.
- `scripts/build-pdf.js` stages browser modules and supporting files from
  pdfjs-dist for both development and production. Keep the main and worker
  versions together. The public cache includes these resources, never user PDFs.
- `eleventy.config.js` combines `index.html`, Nunjucks layouts and site data.
  It copies public resources and bundles Web Awesome and Font Awesome locally.
- Production builds generate `dist/sw.js` from `src/pwa/sw.js` and a list
  of public files hashed by `scripts/build-offline.js`. Registration and
  update prompts live in `src/scripts/pwa/register.js`.
- `ops/` tests and builds from a server clone, then switches the Nginx site
  to a versioned release. No Node process runs in production.

Before proceeding to the library, confirm ten consecutive pages are comfortable
on the target phone. See [PROJECT.md](PROJECT.md) for boundaries and
[USAGE.md](USAGE.md) for commands and the device checklist.
