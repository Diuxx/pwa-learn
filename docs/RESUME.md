# Learn handoff

P-1 provides one static Eleventy application. The French start page is a
placeholder. The approved prototype supplied the Learn icons only. There is no
PDF renderer, data store, demo collection, authentication or synchronization.

- `eleventy.config.js` combines `index.html`, Nunjucks layouts and site data.
  It copies public resources and bundles Web Awesome and Font Awesome locally.
- Production builds generate `dist/sw.js` from `src/pwa/sw.js` and a list
  of public files hashed by `scripts/build-offline.js`. Registration and
  update prompts live in `src/scripts/pwa/register.js`.
- `ops/` tests and builds from a server clone, then switches the Nginx site
  to a versioned release. No Node process runs in production.

Next milestone: P0, a narrow PDF.js reading test using text, illustrated and
scanned documents. Check page navigation, memory limits, zoom, rotation and
margin cropping. Confirm ten consecutive pages are comfortable on the target
phone before proceeding. See [PROJECT.md](PROJECT.md) for boundaries and
[USAGE.md](USAGE.md) for commands.
