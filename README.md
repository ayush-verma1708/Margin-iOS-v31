# Build 30: Two PDFs and notebook colours

For a full codebase onboarding guide, see [Margin architecture](docs/ARCHITECTURE.md).

## Backend development status

A PostgreSQL/Express API scaffold is available in `server/`, but the current
client still uses local IndexedDB and does not sign in, upload PDFs, or sync
changes to that API. The client/server migration is incomplete; starting the
API does not migrate or expose existing local cases.

For backend development, start Docker Desktop and run
`docker compose up -d database`. Copy `server/.env.example` to the
repository-root `.env`, replace
`JWT_SECRET` with a random secret of at least 32 characters, then run
`npm run server:dev`. The API applies its initial PostgreSQL schema on startup.
The sample database credentials are only for local development.

- Home now has a bounded finger-scroll area on iPad instead of overflowing the locked app body.
- Choose App theme, Light yellow or White in the right notebook toolbar. Each section remembers its colour independently of Dotted/Ruled/Plain.
- Tap **＋ Second PDF** above the reader, choose a document from the same case, and select Top and bottom or Side by side. Drag the circular divider to resize. Each pane has its own page position, zoom, selection and annotation tools. Both share the case notes, cross-links and backup data.

See [Build 30 guide](docs/DUAL-PDF.md) for installation and iPad checks. 97 Node tests, web build, Capacitor sync and bundled iOS asset verification passed. Browser tests could not launch because Chromium is unavailable; physical iPad testing is still required. This ZIP updates the app source; no public website has been deployed.

# Build 29: Notebook backgrounds

Choose **Dotted**, **Ruled**, or **Plain** from the background dropdown beside Rename in the right-hand notebook toolbar. Each section remembers its choice locally and in backups. Older sections default to dotted. Patterns follow canvas panning/zooming and support the existing dark/light theme. No ink, note or cross-link data is altered by changing the background.

Install using the existing npm ci → npm run ios:sync → npm run ios:verify → npm run ios:open steps. Back up first and retain your existing signing team and bundle ID when updating over the installed app. Test all three choices, switch sections, relaunch and confirm persistence. Physical iPad acceptance remains necessary.

# Build 28: Notebook sections

Read [Notebook sections](docs/NOTEBOOK-SECTIONS.md) for usage, migration, installation and iPad checks. The right canvas expands freely in every direction within each named section. Both drawing panels now have 13 stroke sizes.

# Build 27: Case Review Workflow

See [Case Review guide](docs/CASE-REVIEW.md) for features, storage, exports, installation and iPad acceptance tests. The PDF scrollbar is now on the left; workspace chrome is smaller.

# Margin for iPhone and iPad — private installation

This is Margin iOS build 25, based on web release 21, source commit
f0a4cffd443bfa1210215ececd7ba56a40dd5182, with native-package gesture, restore and deletion fixes. It is a separate
project: the published website and its data have not been modified. There is no
signed IPA in this ZIP. Sign on your own Mac; you don't need an App Store submission.

## First install on your Mac

1. Install Node 22 or newer (tested with Node 24) and Xcode 26 or newer that
   supports the iPadOS/iOS version on your device. Launch Xcode once and let it
   finish installing its components. In Xcode Settings → Accounts, sign in
   with your own Apple Account.
2. Extract the ZIP into a normal writable folder, such as Downloads. In
   Terminal type `cd ` (with a trailing space), drag the extracted Margin-iOS
   folder into the window, press Return, then run:

       npm ci
       npm run ios:sync
       npm run ios:verify
       npm run ios:open

   The first setup needs internet to obtain npm and Apple Swift package
   dependencies. There is no pod install and no localhost server to run.
   If Xcode reports it cannot resolve Swift packages, check connectivity and
   File → Packages → Resolve Package Versions after npm ci.
3. Connect and unlock the iPad or iPhone, trust the Mac if prompted, and
   choose that device as the run destination in Xcode. In the project navigator
   select App → TARGETS → App → Signing & Capabilities. Enable **Automatically
   manage signing** and select your **Team**. If the default bundle ID
   in.lakshitgaur.margin is unavailable, choose a unique identifier before
   first install, and match appId in capacitor.config.json. Update the ID
   assertion in scripts/verify-ios.mjs if you change the identifier.
4. Click Run (▶︎). If prompted, enable Developer Mode in the device's Privacy
   & Security settings, restart and confirm. Once installed, disconnect the device
   and start Margin from its Home Screen icon. A free Personal Team profile
   expires after seven days: rebuild and run again with the same team and bundle
   ID. Avoid uninstalling between builds; deleting the app can delete its cases.

## Your existing cases and offline use

The app runs the bundled reader, notes UI and PDF worker from its local Capacitor
origin. It never needs the hosted website to start. Case metadata, imported PDFs,
handwriting and links remain in the app's local IndexedDB. The browser and app
have separate storage. Your case documents and Apple credentials are not in this ZIP.

In website Margin select ••• → Backup all cases. Save the JSON in Files, then in
the iOS app select ••• → Restore cases and pick that backup. Restore replaces the
destination workspace; keep the original backup and the browser copy until you
check the app. For new app backups, pick Save to Files in the iOS share sheet.
Imported PDFs are local once added; cloud-only files in a picker need to be
downloaded first. Restore reads 256 KiB chunks, decodes PDF Base64 incrementally,
and stages each PDF in IndexedDB before committing the new case library.
Keep the app open during restore. Extra free storage is needed for the incoming
PDFs alongside existing cases until commit. Notes/metadata and a PDF Blob still
need memory; this is not a guarantee that every size fits every iPad.
Invalid backups and handled storage failures retain the existing library.
A forced app termination during staging can leave unreferenced temporary PDF
records using storage; it does not replace the current library before commit.

Before relying on the app in court, test with a non-sensitive case: import a local
PDF, write quick successive Pencil strokes on both panels, link two PDFs, and
export a backup to Files. Enable airplane mode, fully quit and reopen Margin,
then revisit the case, follow a link, and scroll through your large PDF. Verify
that notes persist. This is the physical-device acceptance test, not a test that
was completed on your iPad here.

## Continuing development

Edit `client/` for the application source. Home is organized under
`client/screens/home/` with React MVP boundaries and registered by
`client/router.js`; other workspace areas continue to use their existing
controllers during the staged migration. Run `npm run dev` for browser
development and `npm run ios:sync` to build/stage web assets and update the
Xcode project. Build over your existing installation with the same identifier
and signing team. Don't delete `ios/` or run `cap add ios` again: that folder
holds the native project, app icon, splash images and privacy manifest.

- `client/`: editable HTML, JavaScript/JSX, CSS, local PDF.js, and features.
- `vite.config.js`: builds the web source to `www/`; Vite compiles the React view
  and preserves the local PDF worker asset.
- `tools/scripts/stage.mjs`: copies production web output into the generated
  iOS asset directory.
- ios/App/App.xcodeproj: native Swift target for iPhone and iPad using Capacitor
  and Swift Package Manager. Local plugins resolve relative to node_modules.
- ios/App/App/public/: synced, bundled web assets. Generated from `www/`, not an
  independent source tree. No server.url is configured.
- tests/: 77 regression tests, including gesture ownership, streaming restore, storage-failure safety and deletion. npm test runs all.
- scripts/verify-ios.mjs: checks bundle parity, plugin registration, local PDF
  assets, privacy manifest membership and device family. This is not an Xcode build.
- docs/README-web-history.md: original web development notes, including older
  limitations that changed in later releases.
- .openai/hosting.json: historical web hosting metadata; the app doesn't use it.

## Verification boundary

The Capacitor CLI generated the native project and completed cap sync ios with
the two native plugins. All 77 Node tests passed. A synthetic 250 MiB PDF (333 MiB JSON backup)
passed streaming decode with 256 KiB reads and a responsive event-loop timer.
This was a parser test, not a real iPad storage/performance test.
A browser end-to-end run was attempted but could not launch due to the test
environment restricting browser sockets; UI/device acceptance remains pending. Xcode and an Apple signing
identity are not available in the build workspace, so no native compilation,
simulator run, hardware Pencil test or signed installation is claimed.

## Build 22 changes and device check

- Lasso: Pencil/mouse selects, moves and scales; fingers pan/pinch.
  Palm events cannot own or end an active Pencil selection. No pen cooldown.
- PDF/margin annotations: pointer owners are removed before capture release.
  Pinch cancellation clears preview, and a completed pinch can transition to
  one-finger pan. A drag returning to its start cannot become a comment tap.
- Restore: existing website JSON format supported, progress shown, PDF data
  staged under fresh storage IDs; source references are remapped together.
- Delete PDF is beside each PDF in the Library. It removes that PDF, its PDF
  and margin annotations, and links to it. Shared notes, ink and excerpt text stay.
- Delete case is beside Rename in the Library. It removes the entire case.
  Both require confirmation, are persisted before UI replacement, and cannot be
  undone. Deleting the last case creates an empty Default case.
- Pencil diagnostics can now export through the iOS share sheet.

On iPad, test lasso with Pencil while fingers pan and pinch, then PDF Pen/Marker
with a resting palm and rapid lift/restart. Restore the website backup, inspect
notes and links across PDFs, quit/reopen, then exercise deletion using a dummy
case. If a gesture still fails, record 10–20 seconds through the workspace
menu's Pencil diagnostics and share the trace. The trace excludes document text.


## Build 24 changes and acceptance checks

- Removed the extra Ink opacity control introduced in build 23. PDF pen is
  opaque again. Highlight opacity controls new highlights and marker strokes.
  Existing annotations retain their saved opacity.
- Highlight slider captures finger/Pencil pointer drags so the horizontal
  toolbar cannot take the gesture. Cancellation releases ownership immediately;
  keyboard interaction stays native.
- Off-screen handwriting is hidden from painting using cached stroke bounds.
  Panning, zooming and resizing refresh visibility on animation frames. Original
  strokes remain in storage and retain their link IDs and lasso/eraser geometry.
- Removed per-linked-stroke blur filters; cross-link symbols remain visible.
  Link marker refresh uses indexed sets/maps instead of nested full-array scans.
- Live handwriting reuses at most two canvas buffers across the app; concurrent
  strokes never share an active canvas. Coalesced points use one board geometry
  read per pointer event. Saves wait while fingers are panning/pinching.
- Build 23 lasso corner/centre handling and PDF scroll momentum are retained.

Validation: 66 Node tests cover pointer ownership, range dragging, viewport
visibility after pan/zoom/transform, canvas reuse, links, restore and deletion.
A synthetic 10,000-stroke / 500,000-point visibility benchmark showed 96 visible
strokes at the starting viewport; cached bounds avoided rescanning all samples.
This is a CPU-only benchmark, not an iPad rendering or frame-rate measurement.

On iPad: drag Highlight opacity with finger and Pencil; write rapid letters on
both an empty and your largest linked board; pan/zoom away and back, check ink
and link symbols return, follow links, lasso/erase/undo, then reopen the case.
These hardware checks remain pending. The recording was inspected but the
underlying case data was not supplied, so its performance was not reproduced.


## Build 25: Home and workspace optimization

Home opens at launch. Case cards support search, recent/name sorting, rename,
confirmed deletion and creation. Continue last case opens the existing case.
Workspace Home saves successfully before leaving, remembers PDF page/scroll/zoom
and board position, then releases the PDF and displayed board paths. The sidebar
inside a workspace contains the current case's PDFs, not the folder list.
Existing notes, IDs and cross-links are reused, with no content migration needed.

Performance changes:
- IndexedDB v3 adds a records store. The manifest and changed records commit
  atomically. Unchanged stroke point arrays are not rewritten. The first save
  converts the on-device representation; exports retain the existing cases JSON
  format. Backup/restore and PDF bytes retain their existing paths.
- Routine saves use idle callbacks where available and defer while writing,
  panning/pinching or board momentum is active. Save diagnostics record durations
  and changed-record counts without document text.
- Uniform spatial indexing narrows lasso, eraser and handwritten-link searches.
- Only visible ink paths are mounted; off-screen paths are recreated from the
  original samples when needed, preserving stacking order and link identifiers.
- Undo snapshots copy mutable metadata but share immutable finished sample
  arrays. Transform and stroke undo/redo interactions have regression coverage.
- Board pan/pinch visual updates are coalesced to display frames; finger panning
  has decaying momentum. New contact stops momentum synchronously.
- PDF rendering has a two-task queue that defers new work during interactions,
  a smaller prefetch margin, explicit page resource cleanup, and a 3.5MP raster
  cap per page. Already-running PDF renders are not forcibly interrupted by
  handwriting. Page shell creation yields every 24 pages; Home does not render
  a PDF before a case is opened. All case metadata is still loaded at startup.

Verification: 77 automated tests and native bundle parity checks. A synthetic
10,000-stroke (500,000 sample) test using an emulated IndexedDB wrote 10,000
records on first migration, one record for an added stroke, and zero stroke
records for a viewport-only change. These are workload counts, not an iPad
speed guarantee. Browser launch is unavailable in this environment; native
compilation, Home visual acceptance, and hardware Pencil/pinch checks remain
for Xcode/iPad. No signed IPA is included.

Before updating, export a backup. Do not uninstall. Keep the same signing Team
and bundle identifier. Earlier app builds cannot read the new on-device records
format directly; use a compatible exported backup if intentionally downgrading.
The website has not been updated.

Device acceptance: open Home, search/rename/create cases, resume each case's
PDF/board position, return Home, quit/reopen, test cross-PDF links and large-board
writing/pan/pinch, lasso/erase/undo/redo, export and restore a backup. Exercise
case deletion only with a disposable case. Highlight slider behavior is retained
from build 24; no new slider changes are included in this release.

## Build 26 — Word import and workspace controls

- Import PDF / Word accepts `.docx` and converts it once, entirely on-device,
  into an ordinary stored PDF. Existing PDFs use the same import path as before.
- The bundled converter is loaded only for Word imports. During conversion a
  progress dialog temporarily blocks workspace input. No conversion service,
  document upload, account or network access is required.
- Word page visuals are rendered to compressed images, one bounded canvas at a
  time (up to 2.2 million pixels). An invisible text layer enables selection,
  search and cross-links for characters supported by the bundled DejaVu font.
  The converted PDF may be larger than the Word file or a Word-exported PDF.
- `.doc` is not supported: export it as `.docx` or PDF first. Limits: 40 MB input,
  120 MB estimated expanded ZIP content, 300 converted pages. These guardrails
  reduce memory risk; they are not a guarantee against every malformed file.
- This is an approximate conversion, not Microsoft's layout engine. Explicit
  and saved page breaks are used; overflowing sections are split between text
  lines when possible. Fonts, tables, headers, footnotes and pagination can
  differ. Comments, tracked-change history and embedded HTML are not retained.
  Unsupported scripts remain visible but may lack complete selectable text.
  Review the PDF before relying on pagination or completeness in legal work.
  For exact fidelity, export to PDF from Word and import that PDF instead.
- Only the resulting PDF is stored in Margin; the source file on the device is
  untouched. Existing backup/export includes the converted PDF automatically.
- A PDF-only vertical scrollbar supports drag, track taps and keyboard navigation.
- The panel separator is 1px with a 26px circular handle and a 44px centre touch
  target. Cancelled or lost pointer capture resets both controls immediately.

Converter source: `src/word-converter.js`; browser bundle generated by
`scripts/bundle-word.mjs`. Dependencies and lockfile are included. Third-party
licences are under `docs/word-licenses` and `dist/vendor/word-fonts/LICENSE.txt`.

Validation: `npm test`, `npm run ios:sync`, `npm run ios:verify`.
Optional actual-browser regression suite: `npx playwright install chromium`,
then `npm run test:browser`. It checks long Word documents, retained text,
no remote requests, scrollbar dragging and divider keyboard controls.
Physical iPad acceptance and Xcode compilation must be performed on a Mac.
