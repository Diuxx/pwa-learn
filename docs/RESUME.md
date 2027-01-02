# Learn handoff

P5 completes the local MVP. P6.1 adds optional Google sign-in through Identity.
The library remains local and shared across accounts in the same browser profile.

- `src/scripts/ui/identity.js` refreshes the in-memory profile on startup, return
  and reconnection. `src/scripts/services/identity-api.js` uses Identity's cookie
  session. The redirect alone never establishes a profile. No Drive sync.

- `src/scripts/ui/library.js` controls the home screen, search, import and book actions.
  `src/scripts/ui/notes.js` builds grouped notes, filters and annotation results.
- `src/scripts/core/backup.js` validates versioned JSON and plans additive
  restores. The store applies each plan atomically. Books awaiting their PDF
  have `missing: true` and reserve their hash until the matching import.
- `src/scripts/ui/annotations.js` handles the reader sheet, overlay and tab-local
  drafts. `src/scripts/core/annotations.js` validates entry changes. Writes
  check the current entry version inside a read-write transaction.
- `src/scripts/services/import-pdf.js` checks the signature, hashes the original
  bytes and renders the first page before saving. The unique active hash also
  guards against simultaneous imports from different tabs.
- `src/scripts/core/library-store.js` owns IndexedDB version 2 with a compound book/page index. Keep schema
  upgrades in its migration function. PDF and cover blobs are separate from
  metadata and committed together. Deletion frees both blobs and the active
  hash, leaving a timestamped record. Reimport starts a new reading history.
- `src/scripts/ui/reader.js` handles saved page IDs, navigation, zoom and resize.
  `src/scripts/services/pdf-reader.js` owns the PDF.js worker and page lifecycle.
  `src/scripts/core/page-layout.js` computes crop bounds and canvas dimensions.
  `src/scripts/core/page-window.js` shares pending renders and cancels pages
  outside the current spread of three or on layout changes.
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

Check offline reopening and reading comfort on the target phone.
See [PROJECT.md](PROJECT.md) for boundaries and [USAGE.md](USAGE.md) for commands.
