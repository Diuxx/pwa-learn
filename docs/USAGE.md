# Learn usage guide

## Development

Run commands from the repository root with Node.js 22.13+ and npm. Node 24 was
used for the initial checks. The lockfile pins the dependencies.

```sh
npm ci
npm run dev
```

Visit [localhost:8081](http://localhost:8081). The Windows launcher is
`lancer.bat`. The shell equivalent is `sh lancer.sh`. Both install dependencies
if Eleventy is missing. To change the port, update the dev command and launchers together.

| Command | Purpose |
| --- | --- |
| `npm test` | Check library rules, page layout, crop bounds, manifest icons and worker release hashing |
| `npm run build` | Build static files in `dist/` |
| `npm run check` | Run tests then build |
| `npm run sync:design-system` | Copy the sibling checkout at `../nicolabz-design-system/src/` into the tracked snapshot |

Review the snapshot diff after synchronization. No sibling repository is required
for a normal build. Keep personal PDFs and backups outside the checkout.

## PDF library and reading

Choose **+** or **Importer un PDF**. Learn saves a local copy with a first-page
thumbnail and detects duplicates by content even after a rename. Invalid files,
password-protected PDFs and storage failures show a message. Tap the profile
icon at the left of the bottom bar in **Livres** or **Notes** for PDF size,
estimated site usage, persistence, offline status, backups and gesture help.
Google sign-in is optional. Learn recognizes an existing Nicolabz Identity
session. Otherwise choose **Se connecter avec Google** in the profile panel.
Signing out also ends the shared session for Pécule and Batch & Co in this
browser. All accounts and local mode share the same library in this browser
profile. Signing in does not upload data or enable Drive sync. Dismissed update announcements
remain actionable in settings until you reload.
The browser may decline persistent storage. Keep the originals separately.

Tap a cover to resume reading. Close with the top-left arrow or Escape.
Use the magnifier to search titles, notes and reminders and the sort menu to reorder **Mes livres**.
Long-press a cover, right-click or use Shift+F10 to hide or delete a book.
**Cachés** restores hidden books. Confirming deletion removes the local PDF
and cover and resets reading history on reimport. The original is unchanged.

- Short pages are vertically centered by default. **Remplir** stretches the
  full page to the reading area. This can distort text and graphics. Tap again
  to restore proportions. Switching modes resets zoom to 100%. The choice lasts
  until the document closes and leaves the original PDF unchanged.
- Tap the page to hide or restore the controls. With the page focused, press
  Enter to toggle the controls. Escape closes the document in either mode.
- Tap the page counter between the arrows, enter a page number and press
  **Aller** or Enter. **Annuler** or Escape keeps your current page.
- Turn pages with the arrows, left/right keys or a horizontal swipe.
- Pinch on the PDF to zoom from 100% to 300% around your fingers. The bars
  stay fixed. Drag with one finger to pan, use plus or minus to move to the
  next zoom level, or tap the percentage to fit the width. A horizontal
  swipe only changes pages at 100%.
- Toggle **Recadrer** to compare the original with a trimmed view. A small
  preview detects non-white pixels and preserves padding. On noisy scans or
  pale pages, switch cropping off to inspect the full original.
- The page uses device pixel density up to six million pixels and 4096 pixels
  per side. These limits apply to the output canvas, not PDF decoding or file size.
  Very large files may exceed the device's memory. This phase renders pixels
  only and does not provide text selection, OCR or an accessible text layer.

The reader preloads adjacent pages and keeps at most three rendered pages
in its cache. Changing zoom, cropping or render width replaces that cache.
PDF.js can still hold the original file and shared resources in memory.

For the phone check, turn through a 300-page PDF, compare early and late
page turns and check resume after reopening. Read ten pages each of a text document, an illustrated
PDF and a scan. Try both orientations, pinch, manual zoom, cropping and turning
pages. Check readability, clipping, responsiveness and browser stability.
Record the device and browser before approving the next phase.

## Page annotations

Tap the ribbon in the reader header to toggle a bookmark. Tap the notes icon
at the right of the page controls to add a **Note** or **Pense-bête** (up to
2,000 characters). Tap an existing entry to edit it or confirm deletion.
Closing the panel keeps unsaved text in this tab for each page and edit.
Reopen the same entry to resume editing. **Annuler** discards that edit.
Save before closing the tab. Only saved entries persist across app restarts.

Check a reminder to mark it done. The first unfinished reminder appears over
the document and opens the same panel. Hide the controls to read beneath it.
Annotations are local and do not modify the PDF. Deleting a book also removes
its annotations from view. Reimporting the PDF starts a new record.

## Global notes and local backups

**Notes** groups annotations by book. Collapse a book by tapping its heading,
filter by type, tap a row to read its page or use the three dots to edit or
remove it. A checkbox toggles a reminder. Hidden books stay out of notes and
search until restored with **Cachés**.

Choose **Notes → Sauvegarde → Exporter en JSON**. Keep the unencrypted file
private. It includes metadata for active books (including hidden ones),
reading progress and saved annotations. PDFs, covers, deleted records and
tab drafts are excluded. Keep the original PDFs separately.

Choose **Importer un JSON**, review the counts and confirm. Existing local
edits and deletions take priority. Missing entries are added once. A matching
local PDF keeps its title and visibility, and receives saved progress only
if unread. For missing PDFs, use **+** with each original file. Learn checks
the SHA-256 hash, size and page count. Renaming is fine. A modified PDF has
a different hash and is treated as a different book.

Test restoration in a fresh browser profile, keeping your source data intact.
Import a PDF before JSON and another afterwards. Repeat the import, reopen
offline and verify page numbers, checkboxes and bookmarks.

## Offline check

The dev server skips worker registration. Serve the production output over
localhost or HTTPS. For example, with Python installed, run
`python -m http.server 8082 --bind 127.0.0.1 --directory dist` after building.
Open [127.0.0.1:8082](http://127.0.0.1:8082), check **Disponible hors connexion** in **Compte et paramètres**,
import a PDF, turn a page and close the browser completely. Disable networking,
reopen the same URL in the same profile and check the thumbnail and saved page
without selecting the file again.
If installation fails, check the network log for missing public assets. Use a
separate port from development to avoid an old worker controlling the dev site.

## Deployment

Use a Debian or Ubuntu server with Bash, GNU core utilities, npm, Node.js,
sudo, curl, OpenSSL and Nginx with sites-enabled support. For HTTPS install
Certbot and its Nginx plugin. The default hostname is `learn.nicolabz.dev`.
Confirm DNS and ports 80 and 443 before requesting a certificate.

For sign-in, register client `learn` in Identity with the exact origin
`https://learn.nicolabz.dev` and `requiresDrive: false`. For development,
allow `http://localhost:8081` on a local Identity instance at
`http://localhost:3000`. Use localhost for both. Google configuration and
the OAuth callback stay on Identity. Without Identity, local reading still works.

Run these commands from a server clone as the deployment user. Replace the email.

```sh
bash ops/deploy.sh --ssl --email=you@example.org
bash ops/check.sh
```

For another host pass `--domain=reader.example.org` to deploy and
`https://reader.example.org` to check. The deploy script also accepts
`DOMAIN` and `CERTBOT_EMAIL` in the environment. The check script takes
a URL without a trailing slash. It checks status codes, the manifest, worker,
security headers and the HTTP redirect for HTTPS sites.

| Operation | Command |
| --- | --- |
| Publish after pulling changes | `bash ops/deploy.sh` |
| Refresh Nginx headers | `bash ops/deploy.sh --nginx` |
| Activate the previous release | `bash ops/deploy.sh --rollback` |
| Preview removal | `bash ops/clean.sh --dry-run` |

Publishing runs `npm ci --ignore-scripts`, tests and the build before switching
`/var/www/learn/current` atomically. The last five releases are retained under
`/var/www/learn/releases`. Nginx configuration follows publication. If it fails,
check the active release and run the checks again after resolving the error.
The script preserves existing TLS configuration in `/etc/nginx/sites-available/learn`
and manages `/etc/nginx/snippets/learn-headers.conf` separately.

## Remove or change the domain

Changing the hostname changes the browser storage origin. Back up any local
data first. Point DNS for the new host at the server. Review the dry run,
then run `bash ops/clean.sh` and type `learn` to confirm only if removal is intended.
This removes the Learn site, headers, releases and eligible dedicated certificate.
Shared certificates are retained. The clone and browser storage stay intact.
For a domain change, repeat the first deployment with the new domain and check
the new URL. The site is unavailable between removal and publication.
