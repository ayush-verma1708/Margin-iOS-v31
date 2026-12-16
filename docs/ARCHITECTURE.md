# Margin architecture and React MVP migration

Margin is an offline-first document workspace packaged for iPhone and iPad with
Capacitor. The current client still stores and edits its workspace locally.
A PostgreSQL-backed Express API foundation now exists under `server/`, but the
client has not yet been connected to accounts, remote storage, or offline sync.
Do not treat the server as the source of truth for current app data.

This document describes the runtime and development architecture of the
application and the staged move from the original imperative JavaScript UI to
React with feature-based Model–View–Presenter (MVP) boundaries. The migration
is intentionally incremental: the React Home screen is the first converted
screen, while the existing workspace controllers continue to serve PDF and
board features until those slices are migrated and verified.

## Migration target: feature-based React MVP

The target structure keeps presentation and application rules understandable
without forcing every capability into React state:

```text
features/<feature>/
  <feature>-model.js       pure feature rules and transformations
  <feature>-presenter.js   view-model creation and user-action coordination
  <feature>-view.jsx       React screen/components and presentation
  <feature>-service.js     feature-specific use cases or adapters (as needed)

services/
  storage/                 IndexedDB repositories
  documents/               PDF.js and Word conversion adapters
  native/                  Capacitor filesystem/share adapters
```

In this arrangement, a View renders the presenter's view model and forwards
user actions. A Presenter coordinates the screen and calls models/services. A
Model owns domain rules and data. A service/repository owns an external
boundary such as IndexedDB, PDF.js, or a Capacitor plugin. Existing modules
already contain many reusable model/service functions; they should be moved or
wrapped only when a screen is migrated, rather than duplicated.

`client/screens/home/` is the first concrete screen. Its `home-view.jsx`,
`home-presenter.js`, and `home-model.js` separate layout, actions, and pure
view-model logic. `home.js` is the adapter mounted through `client/router.js`;
its callbacks still use the existing case, storage, backup, and navigation
operations.

The remaining PDF, board, review, and workspace UI is not yet a full React
rewrite. Keep this explicit boundary while migrating: do not make a blanket
conversion or remove the compatibility controller until each feature's tests
and device behavior are covered.

## 1. Application in one paragraph

Margin has two main experiences:

1. A Home screen for searching, opening, creating, renaming, backing up, and
   deleting case folders.
2. A case workspace containing one or more PDFs, a shared infinite research
   board, and an optional second PDF pane.

The web application runs in a WKWebView when packaged by Capacitor.
`client/app.js` is the application composition root: it opens IndexedDB, owns
the active case, initializes readers and board systems, and connects screen
events to feature controllers. Document import/open workflows, case
delete/restore operations, and undo/redo history live in separate modules.

The client has no login or API calls today. PDF bytes, case metadata, notes,
handwriting, and cross-links are stored locally on the device. The new server
can be run separately for backend development, but its data is not synchronized
with the app.

## Start here: common files

Use this as the practical map for day-to-day changes. Most product behavior
currently lives in the client. The server is a separate API foundation and is
not yet connected to the client.

| If you are changing… | Start with… | Responsibility |
| --- | --- | --- |
| Page shell and workspace layout | [`client/index.html`](../client/index.html) | Shared DOM for Home, PDF panes, board, dialogs, and controls. |
| Startup and cross-feature wiring | [`client/app.js`](../client/app.js) | Opens local storage, owns active state, initializes readers and board systems, and connects UI events to feature controllers. |
| Home screen | [`client/router.js`](../client/router.js) and [`client/screens/home/`](../client/screens/home/) | Registers Home. `home-view.jsx` is layout; `home-presenter.js` handles UI actions/view models; `home-model.js` contains pure ordering/filter logic; `home.js` mounts React. |
| Case data and lifecycle | [`client/features/cases/`](../client/features/cases/) | Case creation/migration, deletion and restore workflows (`case-lifecycle.js`), notebook sections, and case-review behavior. |
| PDF reading, imports, annotations, backup/restore | [`client/features/documents/`](../client/features/documents/) | PDF.js integration, import/open workflows (`document-workflow.js`), reader lifecycle, annotations, conversion, and backup handling. |
| Handwriting and board interactions | [`client/features/board/`](../client/features/board/) and [`client/core/workspace-history.js`](../client/core/workspace-history.js) | `board-input.js` owns pointer/gesture behavior; `board-renderer.js` renders cards and link pins; neighboring modules handle lasso, text notes, visibility, indexing, and per-case undo/redo history. |
| Reusable client helpers | [`client/shared/`](../client/shared/) | Geometry/model rules, native bridges, gesture helpers, layout controls, and diagnostics. |
| Styling | [`client/style.css`](../client/style.css) | Web and iOS WebView presentation. |
| Server HTTP setup | [`server/server.js`](../server/server.js) and [`server/app.js`](../server/app.js) | Startup/migration/listening lifecycle, then Express middleware and route wiring. |
| Server configuration/database connection | [`server/config/env.js`](../server/config/env.js) and [`server/config/database.js`](../server/config/database.js) | Reads environment settings; `createPool()` builds the PostgreSQL connection pool. SQL schema is in `server/migrations/`, while feature models issue the queries. |
| Server feature behavior | [`server/routes/`](../server/routes/), [`server/controllers/`](../server/controllers/), [`server/models/`](../server/models/), [`server/views/`](../server/views/) | Routes map endpoints, controllers validate/coordinate requests, models access PostgreSQL/files, and views shape JSON responses. These “views” are not HTML pages. |
| Regression tests | [`tests/`](../tests/) | `*.test.js` files run with `npm test`; `browser/*.spec.mjs` files are Playwright browser tests. |
| Build and packaging | [`tools/scripts/`](../tools/scripts/) and [`package.json`](../package.json) | Bundles converters, builds/stages the client, checks imports, and verifies iOS assets. |
| Native iOS shell | [`ios/`](../ios/) and [`capacitor.config.json`](../capacitor.config.json) | Xcode project, Capacitor configuration, app lifecycle, and native plugin wiring. Most web UI changes do not belong here. |

### How the application runs today

For browser development, `npm run dev` starts Vite with `client/` as its root.
The browser loads `client/index.html`, which provides the shared workspace
markup and imports `client/app.js`. The app opens the `margin-workspace`
IndexedDB database, hydrates cases and PDF Blobs, installs the Home screen,
and then saves case changes back to local IndexedDB. Opening a case lets the
PDF reader and board features render from that locally stored state.

The iOS app uses the same built web client: `npm run build` produces `www/`,
and `npm run ios:sync` copies the result into the Capacitor Xcode project.
Edit `client/` or the converter source under `packages/converters/src/`, not
the generated `www/` or `ios/App/App/public/` copies.

The server runs separately. `server/server.js` validates configuration, uses
`server/config/database.js` to create a `pg.Pool`, executes the initial SQL
file, then starts the Express app. A request passes through a feature route,
controller, model, and JSON view. **The current client does not call this API**:
it has no login screen or sync queue, and its cases remain local. Starting the
server therefore does not upload or migrate the app's local data.

### Useful development commands

```text
npm run dev            Run the browser client at http://localhost:5173
npm test               Run Node regression tests
npm run check:imports  Check relative client imports
npm run build          Bundle converters, build client, and stage iOS web assets
npm run ios:sync       Build and synchronize the Capacitor iOS project
npm run ios:verify     Check required staged iOS assets
npm run test:browser   Build and run Playwright browser tests
```

Server development additionally requires PostgreSQL and a root `.env` based on
`server/.env.example`; see [Server foundation](#server-foundation) below.

## 2. Directory map

- `client/` — browser and Capacitor web application source
- `server/` — Express API, MVC modules, PostgreSQL migration, authentication,
  and private PDF file storage; not yet used by the client
- `ios/` — Xcode project and native shell
- `packages/converters/src/` — DOCX and case-review export converter sources
- `tools/scripts/` — build, staging, and iOS verification tools
- `tests/` — Node and browser regression tests
- `docs/` — product and implementation guides
- `node_modules/` — installed dependencies; do not edit or commit generated
  changes
- `www/` — generated browser staging output
- `dist/` — legacy/generated web output referenced by older build notes
- `ios/App/App/public/` — generated web assets copied into the iOS app

Do not edit `www/` or `ios/App/App/public/` directly. The build process recreates
the staging directories from `client/`.

### Primary source areas

- `client/shared/` — IDs, geometry, native bridges, gesture helpers,
  workspace layout, panel controls, and pencil diagnostics
- `client/features/cases/` — case data, notebook sections, case review, and
  case deletion
- `client/screens/home/` — Home layout, presenter, and view-model logic
- `client/features/documents/` — PDF loading/rendering, text selection,
  dual-reader support, page annotations, incremental storage, restore streaming,
  and Word conversion
- `client/features/board/` — handwriting, live stroke rendering, erasing,
  lasso selection, text notes, stroke indexing, visibility, and undo
- `client/vendor/` — bundled PDF.js and converter output
- `ios/App/` — native Xcode project and Capacitor configuration
- `tools/scripts/` — Word/review bundling, staging, import checking, and iOS
  asset verification

Most legacy feature modules remain framework-free JavaScript. Home uses React
with MVP boundaries; the remaining UI and application state still use the
existing imperative controller.

The source is now under the root-level `client/` directory, and Home is
registered through `client/router.js`. The workspace remains in the legacy
shared `index.html` and `app.js`; it and its features have not yet been
reorganized into screen folders or fully separated from UI logic.

### Server foundation

The API is Express 5 with PostgreSQL (`pg`) and JWT bearer authentication.
`server/server.js` validates configuration, applies
`server/migrations/001_initial.sql`, constructs the app, and listens on the
configured port. `server/app.js` wires dependencies and middleware.

Each feature has a model, view, controller, and route module:

- Authentication: `auth` handles registration, login, and the current session.
- Cases: `cases` handles user-owned case metadata, names, open timestamps, and
  case deletion.
- Records: JSON case records are limited to an allowlist of collections and
  stored in `case_records`.
- Documents: PDF upload/download/delete uses a private filesystem directory;
  PDF bytes are not stored in PostgreSQL.

`server/routes/index.js` aggregates feature routes. Shared helpers live in
`server/services/`, `server/middleware/`, `server/config/`, and `server/utils/`.
Every case/record/document query scopes access by the authenticated user. The
API does not currently have automated schema version tracking: the SQL file
uses idempotent `CREATE TABLE/INDEX IF NOT EXISTS` statements and runs at
startup.

To run the API locally, start Docker Desktop, run `docker compose up -d
database`, copy `server/.env.example` to the repository-root `.env`, replace
`JWT_SECRET` with a random value of at least 32 characters, then run
`npm run server:dev`. The server uses `DATABASE_URL`, runs the initial SQL
migration on startup, and defaults to port 3000. Registration is allowed by
default outside production and disabled in production unless explicitly
enabled. The sample PostgreSQL credentials are development-only.

The server scaffold is not production deployment guidance. A deployment still
needs TLS, durable/private file storage with backups, a real secret-management
strategy, database backup/restore, migration versioning, operational limits,
and a registration policy. Offline outbox/retry, account UI, client API
services, and migration/synchronization of existing IndexedDB data remain
unimplemented.

## 3. Startup and application lifecycle

The browser loads `client/index.html`, which imports `client/app.js`. The HTML
establishes the shared DOM for
the header, case sidebar, PDF panes, board, dialogs, toasts, and search UI.

The startup path is:

```text
index.html
  -> app.js module
  -> open margin-workspace IndexedDB database
  -> create/get projects, records, and documents stores
  -> expand the v3 on-device state
  -> hydrate PDF Blobs from the documents store
  -> migrate/validate the case library
  -> select the active case
  -> create the screen router and install the Home screen
  -> show the case library
```

If opening storage fails, the UI remains available but reports that storage is
unavailable. The application does not silently fall back to in-memory-only
storage.

The central state variables in `app.js` include:

- `library` — the complete set of case folders and the active case ID
- `state` — the currently selected case
- `db` — the IndexedDB database
- `incrementalStore` — incremental on-device persistence
- `pdf` — the currently loaded primary PDF.js document
- `pdfReader` — continuous primary PDF renderer
- `dualReader` — optional second PDF reader
- `pdfAnnotations` — primary PDF annotation controller
- `boardStroke` — ownership for the active Pencil/mouse handwriting stroke
- `lasso` — lasso selection controller
- `workspaceHistory` — owns undo/redo stacks and per-case history snapshots

The workspace history controller keeps independent undo histories per case.
Switching cases stores the current history and restores it when returning.

## 4. Case and workspace model

The baseline case is defined by `shared/model.js`:

```js
{
  version: 1,
  id,
  name,
  docs,
  cards,
  strokes,
  anchors,
  links,
  marks,
  pdfAnnotations,
  viewport,
  active,
  page,
  notebook,
  review
}
```

The case library wrapper has the following shape:

```js
{
  format: 'margin-cases',
  version: 2,
  activeCase: caseId,
  cases: [...]
}
```

Important domain objects:

- **Case** — a folder containing PDFs and one shared research board
- **Document** — PDF metadata plus a `Blob` or legacy Base64 string
- **Card** — a text/empty/excerpt note on the board
- **Stroke** — handwriting points, stroke width, colour, and section ownership
- **Anchor** — a destination or source on a PDF, handwriting, or board note
- **Link** — a reference between two anchors
- **Mark** — a text highlight or underline
- **PDF annotation** — PDF ink or a comment
- **Notebook section** — a named view of the shared board with its own viewport
  and background preferences

All IDs are generated in `shared/model.js` using `crypto.randomUUID()` when
available, with a random hex fallback.

Case boundaries are strict. `validateCases()` prevents:

- duplicate case or PDF IDs
- a PDF belonging to two cases
- cross-case links or anchor references
- a review entry referencing a document from another case

## 5. Home screen and workspace navigation

`screens/home/home.js` creates the Home DOM and uses `orderedCases()` to search
and sort cases.

Home supports:

- continue the last case
- search by case name
- sort by recent activity or name
- create, rename, and delete cases
- backup and restore the whole library

Before opening or leaving a case, `app.js` flushes pending writes. If a stroke,
lasso, pinch, PDF annotation, or dual-reader operation is active, navigation is
blocked until it is safe.

Opening a case:

1. flush the current save
2. hide Home
3. switch the active case
4. restore the case undo/redo history
5. render its PDF list and board
6. reopen the previously active PDF and page
7. restore saved PDF/board view state

Returning Home calls `resetCaseView()` and removes currently mounted board paths
and PDF page resources. The case metadata remains loaded, while expensive UI
objects are released.

## 6. PDF loading and rendering

`features/documents/pdf-engine.js` imports PDF.js from the compatibility build
instead of the generic build. The compatibility build avoids newer Map,
Iterator, and Promise assumptions that can be unsupported by older iPad
browser runtimes.

PDF loads in `pdf-files.js`:

- Imported PDF `Blob` values are passed to PDF.js through a custom byte-range
  transport.
- PDF.js requests 1 MiB ranges rather than forcing the complete Blob through a
  large JavaScript string.
- The reader races range reads against a read failure promise so an I/O error
  can abort a stalled document task.
- Legacy Base64 PDF strings are decoded into a byte array for compatibility.

`ContinuousReader` creates a page shell for every PDF page, but creates canvases
and text layers only for nearby pages. Shell creation yields every 24 pages.
This keeps very large PDFs navigable without mounting every raster at once.

Rendering has several safeguards:

- IntersectionObserver loads and releases pages around the viewport
- a two-task render queue limits concurrent PDF work
- new PDF work is deferred while interactions are active
- page raster resolution is capped at 3.5 megapixels
- device pixel ratio is bounded at 2
- released page canvases are cleared
- page generation tokens prevent stale renders after switching PDFs
- PDF renders are not forcibly cancelled by board handwriting

Zoom modes include Fit PDF, Page + notes, and fixed percentages. Page updates
derive the active page from scroll offset and update the page-number control.

Search in the primary reader is implemented in the PDF search UI in `app.js`.
The secondary reader in `dual-reader.js` also has its own search form.

## 7. Primary and secondary PDF panes

The primary pane is the original full reader. The dual-reader module moves that
HTML and reader UI into `#primaryPdfPane` and adds a second pane.

The second PDF:

- can be any PDF in the same case
- supports its own active page, zoom, and text-selection mode
- supports Pen, Marker, Eraser, Link spot, Comment, and Edit marks
- has its own continuous PDF reader and annotation controller
- shares the case anchors, marks, links, PDF annotations, notes, and backups

The divider supports:

- top/bottom layout
- side-by-side layout
- mouse/Pencil pointer dragging
- keyboard arrow adjustments
- 20–80 percent size limits
- cancelled or lost pointer capture cleanup

Changing the active PDF or layout is blocked while a PDF annotation stroke or
touch interaction is active.

## 8. Text selection and PDF annotations

PDF text selection is handled in `pdf-reader.js` and `text-selection.js`.

There are two selection modes:

- native browser selection for supported touch/mouse interaction
- tap selection for iOS touch devices

Tap selection asks the user to tap the first word and then the last word. The
range is measured using DOM ranges, but a native selection is not installed,
which avoids WebKit text/image handles replacing canvas interaction.

Selection produces normalized rectangles relative to the page:

```js
{ x, y, w, h }
```

Selection actions include:

- create a highlight
- send the excerpt to the board
- link the selected passage to a board item or another PDF location
- clear the selection

`PdfAnnotations` provides:

- PDF pen strokes
- marker/highlighter strokes
- highlight opacity and style
- comment pins
- spot links
- highlight editing
- erasing
- undo/redo integration

Pointer ownership is explicit. A pen or mouse owns an annotation session and
finger touch/palm events cannot end or replace it.

## 9. Infinite notebook board

The board is a large transformed DOM surface. Its `#world` element contains:

- an SVG for handwriting
- card DOM elements
- link pin elements
- a dotted, ruled, or plain CSS background

Board coordinates are world coordinates. `worldPoint()` converts screen
coordinates into world coordinates using the viewport:

```js
x = (screenX - viewport.x) / viewport.zoom
y = (screenY - viewport.y) / viewport.zoom
```

The board supports:

- text cards
- PDF excerpts
- Apple Pencil writing
- mouse/pen writing
- marker strokes
- erasing
- lasso selection
- moving/resizing selected strokes
- undo/redo
- pan and pinch
- momentum finger panning
- cross-links

Finger gestures and Pencil writing are guarded separately. `ink-input.js`
contains the `StrokeSession` ownership primitive. `stylus-touch-guard.js`
prevents finger-generated events from taking over while stylus annotation tools
are active.

### Notebook sections

`notebook.js` adds named sections over the same case-wide content store.

Each section owns:

- a viewport pan/zoom position
- a dotted, ruled, or plain background
- an app-theme, light-yellow, or white paper colour

Cards and strokes use an optional `section` ID. Items without a section belong
to the migrated original section. Switching sections does not change content
IDs, so links remain valid across sections.

## 10. Handwriting performance model

Finished strokes are stored as immutable point arrays. `undo-state.js` copies
mutable metadata but shares finished stroke point arrays for undo snapshots.

Several optimizations are used to keep large boards responsive:

- `StrokeIndex` provides a uniform spatial index for lasso and eraser searches
- `BoardVisibility` mounts only strokes visible in the viewport
- off-screen strokes are recreated from original point samples when visible
- live writing uses bounded canvas buffers
- pointer coalesced events are read through `StrokeSession`
- board pan/pinch visual updates are coalesced to animation frames
- saves are deferred while writing, panning, or moving
- strokes remain in storage even if they are outside the current viewport

The board visibility code does not delete hidden strokes. It only controls
which stroke DOM/SVG elements are mounted.

## 11. Links and cross-links

Cross-links use a pair of IDs:

```js
{ a: anchorId, b: anchorId }
```

Supported anchor types include:

- PDF text ranges
- PDF spot links
- handwriting strokes
- board cards
- board excerpts

The link flow is:

1. select or create a source anchor
2. enable **Link**
3. choose the second PDF, a board item, handwriting, or PDF location
4. store a link pair in `state.links`
5. redraw both visible surfaces

When selecting the source on an open PDF, the app stores `pending` link state.
The board and PDF UI use it to show which source is awaiting a destination.

Deleting a PDF removes:

- PDF and margin annotations belonging to that PDF
- PDF/spot anchors belonging to that PDF
- cross-links touching those anchors
- that PDF record

Shared board cards, handwriting, and excerpt text remain.

## 12. Case review workflow

`features/cases/case-review.js` and `case-review-model.js` implement a structured
case-review checklist inside a case.

Review sections include:

- documents
- applications
- evidence
- issues
- follow-up
- disposition

The review contains:

- document registration and page references
- completed/incomplete entry statuses
- free text fields
- an audit checklist
- an optional manual override

The review is exportable as:

- plain text lines
- print-friendly HTML
- a PDF generated through `vendor/review-pdf.js`

PDFs and review entries use the same case, and cross-case document references
are rejected during validation.

## 13. On-device persistence

IndexedDB database: `margin-workspace`

Database version: 3

Object stores:

| Store | Purpose |
|---|---|
| `projects` | current case-library metadata and on-device storage manifest |
| `records` | individually stored cards, strokes, anchors, links, marks, annotations |
| `documents` | PDF `Blob` values or legacy document data |

### Incremental save format

`IncrementalStore` is the on-device v1 representation of the case library. It
writes:

- a lightweight `projects.current` manifest
- individual records in `records`
- PDFs in `documents`

The manifest stores record IDs rather than embedding mutable record arrays in
the case object. `expandStored()` rehydrates those records after opening the
app.

Record keys combine the case ID, collection name, and item ID. A record
signature includes immutable point-array identity and JSON of the remaining
fields.

Each save reports:

- changed record count
- total record count
- write duration

Saves are debounced and normally happen on idle callbacks. A save is deferred
if:

- a stroke is active
- an interaction gesture owns a pointer
- board momentum is active
- PDF/board editing touches are active
- a dual-reader annotation is active
- a destructive operation is running

The app saves after 900 ms of debounce and retries while interaction is active.
The document visibility handler attempts a final flush when the page becomes
hidden.

### PDF document storage

Each PDF retains a stable document ID. Import stores the original PDF Blob in
`documents` first and stores document metadata in the case library. The Blob is
not Base64 encoded in the case library.

If a PDF already exists in `savedDocuments`, its bytes are not rewritten during
routine saves.

## 14. Backup and restore

Backups use the compatibility JSON format rather than the incremental IndexedDB
representation. `backupBlob()` is in `pdf-files.js`.

A backup has:

```text
{
  format: "margin-cases",
  version: 2,
  activeCase: "case-id",
  cases: [ ... ]
}
```

The PDF `data` field is Base64 encoded. To avoid large in-memory Base64 strings,
`backupBlob()` creates Blob parts in 192 KiB chunks and encodes 3-byte-aligned
blocks.

`readBackup()` streams the JSON in 256 KiB chunks:

- text strings are parsed incrementally
- JSON object nesting is bounded
- text fields have a 16 MiB limit
- PDF Base64 is decoded incrementally
- every decoded PDF is staged under a new storage ID
- the existing library is not replaced until all staged documents and the new
  case manifest have been written

If restore fails, staged uncommitted PDF records are removed and the current
library remains in place.

On iOS, `exportOnIOS()` writes the backup to the Capacitor cache in bounded
192 KiB chunks and opens the native Share sheet. Browser exports use a normal
download blob.

## 15. Word import

PDF and Word import share the main import path.

For a `.docx` file:

1. `prepareDocument()` validates input name/type and size.
2. The bundled DOCX converter is loaded lazily.
3. The source is converted entirely on-device.
4. Word pages are rendered to images.
5. A transparent PDF text layer is generated for supported text.
6. The result is stored as an ordinary PDF in the case.
7. The original DOCX is not uploaded or stored.

Word conversion limits include:

- 40 MB source file
- 120 MB estimated expanded ZIP content
- 300 output pages
- one bounded conversion canvas at a time
- a 2.2 million-pixel canvas size guard

This is an approximate converter, not Microsoft Word layout fidelity.
Unsupported Word features may not survive conversion. PDFs are recommended for
documents requiring exact pagination or legal review.

The converter is built by `tools/scripts/bundle-word.mjs` using esbuild and
loaded from `client/vendor/word-converter.js`.

## 16. Undo and redo

Undo entries are stored in `history`; redo entries are stored in `future`.

There are three entry types:

- snapshots of mutable case metadata
- remove-an-item instructions
- add-an-item instructions

Finished strokes and PDF annotations share immutable point arrays with undo
snapshots. Mutating an existing object should create a checkpoint before the
mutation, then call `save()`.

Undo/redo is case-scoped. Switching cases changes the active history stacks.
Notebook section switches occur before snapshot undo restoration when an entry
belongs to a different section.

## 17. Native iOS packaging

The app is packaged with Capacitor 8.

`capacitor.config.json` defines:

- app ID `in.lakshitgaur.margin`
- app name `Margin`
- web directory `www` (Vite production output)
- hostname `localhost`
- iOS custom scheme `capacitor`
- dark native background

The Xcode project is under `ios/App/App.xcodeproj`. Native plugins are resolved
through Swift Package Manager:

- Capacitor core
- Capacitor iOS
- Filesystem
- Share

The native shell runs the bundled web assets rather than a hosted website or
development server. A build is intended to remain offline after installation.

Important native flows:

- filesystem plugin writes backup chunks to cache
- Share plugin opens the iOS share sheet
- WKWebView loads the generated local assets
- no server URL is configured

## 18. Build and staging pipeline

Scripts are defined in `package.json`:

| Command | Purpose |
|---|---|
| `npm ci` | install exact locked dependencies |
| `npm run build` | bundle converters, build React/web assets with Vite, and stage iOS assets |
| `npm test` | run Node regression tests |
| `npm run check:imports` | check source imports |
| `npm run ios:sync` | build, then run `cap sync ios` |
| `npm run ios:verify` | verify required iOS bundle assets |
| `npm run ios:open` | open the Xcode project |
| `npm run test:browser` | build and run Playwright browser tests |
| `npm run dev` | run Vite against the web source for browser development |

The build pipeline:

1. `bundle-word.mjs` bundles DOCX/PDF converter entry points into
   `client/vendor/`
2. Vite compiles the HTML, JavaScript, JSX, and CSS into `www/`
3. `stage.mjs` copies the built web application to `ios/App/App/public/`
4. `verify-ios.mjs` confirms the web entry point, PDF worker, and converter
   assets exist

Never edit generated files under `www/` or `ios/App/App/public/`. Edit source
under `client/`, then rebuild/sync. Vite's output is the Capacitor
`webDir`; it is not the editable source tree.

## 19. Testing

The Node test suite is discovered by `node --test tests/*.test.js`.

Test areas include:

- case validation and migration
- Home sorting and transitions
- delete/restore boundaries
- incremental storage
- streaming backup parsing
- PDF file/range loading
- PDF annotation behavior
- text selection
- board strokes and lasso behavior
- board text and links
- notebook sections
- dual PDF reader
- render performance
- stylus/pointer ownership
- save optimization
- iOS backup behavior
- case review

Browser tests under `tests/browser/` use Playwright for import and review flows.
Chromium must be installed and browser launch must be permitted.

## 20. Safe change checklist

When changing a feature, follow the existing module boundary:

1. Put pure state/geometry logic in a small module and export testable functions.
2. Keep DOM orchestration in `app.js` or the relevant feature controller.
3. Add or update a test under `tests/`.
4. Update a notebook/board item or PDF record through the normal state and
   checkpoint/undo path.
5. Call `save()` after persistent state changes.
6. Run `npm test`.
7. Run `npm run build` and `npm run ios:verify`.
8. Run `npm run ios:sync` on a Mac for native changes or asset updates.

Before changing storage:

- preserve the exported backup format
- keep legacy Base64 PDF support
- keep `margin-cases` validation compatible
- test restore, delete, and downgrade scenarios
- do not clear PDF data or records before a transaction succeeds

Before changing gestures:

- ensure the application blocks navigation during active writing
- release pointer capture on cancel/lost-capture
- keep Palm/Pencil ownership separate
- save only after pointer state and momentum are inactive

Before changing PDFs:

- preserve stale-render generation checks
- clean up canvases and page proxy resources
- keep page shell/yield behavior for large documents
- test switching, closing, zoom, and dual-pane layout

## 21. Runtime data-flow summary

```text
DOM and pointer events
  -> app.js or feature controller
  -> validate/check active case boundaries
  -> mutate domain state
  -> optional undo checkpoint
  -> debounced flushSave()
  -> IncrementalStore.write()
  -> projects, records, documents IndexedDB transactions
  -> in-memory library remains the rendered source of truth
```

PDF and Word bytes stay separately stored from lightweight case records.
Exported backups remain an independent compatibility format.

## 22. Development setup

Use Node 22 or newer. Node 24 is referenced in the release notes and build
verification.

For browser/source development:

```text
npm ci
npm run dev
npm test
npm run build
npm run check:imports
```

For iPad/iPhone development on macOS:

```text
npm ci
npm run ios:sync
npm run ios:verify
npm run ios:open
```

Then configure signing in Xcode, select a physical iPhone/iPad destination,
and run the app. The existing bundle ID can be changed only if the Xcode
configuration and verification scripts are kept consistent.

## React migration sequence

Migrate one screen or bounded feature at a time:

1. Extract/retain pure feature rules in a model module and add focused tests.
2. Define a presenter view model and action API that can be tested without a
   browser or React renderer.
3. Build the React view from that view model; keep it free of storage and native
   plugin calls.
4. Adapt current controller/service functions at the screen boundary.
5. Run unit tests, production build, import checks, iOS asset verification, and
   browser/device acceptance tests before removing old DOM code.

Suggested order after Home: case library/workspace navigation, case review,
PDF pane controls, PDF annotations and selection, notebook controls and board
cards, then handwriting/gesture surfaces. Keep PDF canvas and pointer-heavy
surface lifecycles in dedicated adapters/controllers; React should not rerender
the canvas for every Pencil sample.
