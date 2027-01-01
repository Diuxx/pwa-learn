# Learn project reference

Learn is a mobile-first, local-first personal PDF reader. P-1 establishes the
shared Nicolabz skeleton from Diuxx/budget-nicolabz at 455169a, using its
Eleventy path only. There is no application server. Use Nunjucks, native
JavaScript modules, Web Awesome and the shared Nicolabz design system.

## Boundaries

- Keep page composition in `index.html`, `_includes/` and `_data/`.
- Put domain rules and future storage migrations in `src/scripts/core/`.
  Keep these independent of DOM rendering.
- Keep browser interactions in `src/scripts/ui/`, integration adapters in
  `src/scripts/services/` and public settings in `src/scripts/config/`.
  No secrets or personal files may enter the public source tree.
- Keep app styles in `src/styles/`. Synchronize `src/nicolabz-design-system/`
  from the upstream project. Never customize the copied files in place.
- Use `scripts/` for build tools and Node tests. Keep the public shell cache
  separate from future user document storage. Never clear unrelated keys or caches.
- Keep releases, checks and removal scoped to Learn. See [USAGE.md](USAGE.md).

## Product constraints for future work

The approved prototype defines the mobile interaction contract. The home page
starts with recent reads, recent additions and the full library. The floating
bar contains Books, Notes, Search and Import in this order. Preserve the French
interface, accessible names, safe areas and the approved Learn logo.

Proceed one phase at a time. P0 evaluates PDF.js readability on a phone before
implementing the library. Keep PDFs intact. Bind annotations to stable page IDs.
Plan for IndexedDB and local use before optional Identity integration. Do not
store PDFs in the service worker cache or silently overwrite conflicting data.

Run `npm run check` for changes. For interface work, verify 320, 390 and 768 px,
keyboard navigation and touch interactions. Report physical-device checks separately.
