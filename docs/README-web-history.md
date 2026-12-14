# Margin — foundation release

A browser-local research workspace. Serve `dist/` over HTTP(S). No build or external CDN is required. Run `npm test` for the model tests.

## Architecture

- `dist/app.js`: PDF.js controller, input handling, application state, IndexedDB persistence and UI. This foundation uses ES modules rather than a framework build.
- `dist/model.js`: stable IDs, coordinate transforms, anchor-range remapping, schema version and backup validation.
- `dist/vendor/`: locally hosted PDF.js renderer, worker and text-layer styles.
- `dist/style.css`: adaptive split workspace, dark/light UI.
- `tests/model.test.js`: coordinate, text-edit and round-trip tests.

PDF anchors retain document IDs, page numbers, quotes and normalized page rectangles. Canvas objects retain world coordinates. Ink strokes have stable identities. Typed-range anchors retain object IDs and offsets, shift for edits before the selection, and become orphaned for overlapping edits. Link records reference two anchors rather than screen positions. Moving a card does not affect its anchor.

PDF.js owns the page raster and selectable text layer; a separate SVG layer draws highlights. The infinite board uses a translated/scaled DOM layer with SVG ink. PDF page shells form a continuous scroll surface. Page dimensions are loaded as metadata; only nearby pages retain raster and text layers. Active selections are pinned to avoid disrupting iPad selection handles. The original PDF remains unchanged. PDF data is stored separately from workspace metadata in IndexedDB so autosave does not rewrite document payloads after each pen stroke. Existing snapshots migrate on save.

## Implemented

Multiple PDF import and switching, continuous lazy page rendering, page navigation, text search, text selection, passage highlights, source-linked excerpt cards, typed notes, canvas pan/zoom, freehand pen/highlighter, stroke eraser, note movement, undo/redo, bidirectional passage-to-note/text/stroke links, passage-to-passage links, inline link symbols and contextual destination chooser, source focus/back navigation, local autosave, manual JSON backup/restore, adjustable split layout and theme toggle.

## Verification

Automated tests cover transforms, scale-independent PDF rectangles, edits before text anchors, overlapping edits, and JSON round trips. Browser checks: PDF import/render, text selection (native and two-tap), excerpt creation, typed note editing, excerpt movement, source navigation, search, reload persistence, precise note-text linking, inline bidirectional navigation, continuous scroll, and sidebar visibility. Actual iPad/Pencil and Android/S Pen behavior is unverified. Backup import UI, multitouch, and high-volume performance still require end-to-end testing.

## Partial / not implemented

This is not the full production specification. Phase 1 core workflows are present; Phases 2 and 3 are partial. Phases 4 and 5 are largely pending.

Not implemented: dual-page rendering, thumbnails/outlines/bookmarks, rotation, lasso/grouping, pressure/tilt rendering, hardware palm rejection, rich text, images/shapes, resizable excerpt cards, connector curves and offscreen indicators, ink-group and region anchors, link labels/color editing, orphan repair UI, multiple projects/boards/folders, project-wide search, annotated PDF/image/notes export, OCR, offline PWA, cloud sync, spatial culling and large-document benchmarks. Source references work through inline symbols beside PDF passages, selected note text, notes, and ink. A single destination opens directly; multiple destinations use a small contextual chooser.

Next: grouped ink anchors, lasso, editable exports and device testing.

## Try it

1. Import a searchable PDF and select a passage.
2. Choose Send to notes, move the excerpt by its header, then use its source button.
3. Add a note. Select another PDF passage, choose Link to note, then drag-select a sentence in the note.
4. Tap a ⌁ symbol beside the linked passage or note. Reload and repeat.
5. Use Backup to retain an independent copy before clearing browser storage.

## Tablet reader update

`dist/pdf-reader.js` owns continuous page lifecycle, selectionchange/touch-end handling, exact source focus and PDF link pins. Native text selection remains enabled with WebKit-specific CSS. Select text offers a two-tap word-range fallback without blocking vertical scrolling. The library toggle persists on the same device and opens as an overlay on narrow screens. Existing workspace schema and anchor IDs are unchanged.

## iPad selection compatibility fix

The PDF engine now uses the matching PDF.js 5.6.205 legacy/compatibility renderer and worker, bundled locally under new asset names to avoid reuse of the previous generic build. `pdf-engine.js` centralizes both imports. On touch devices two-tap selection is enabled by default. It measures DOM text ranges and paints its own highlights without installing a browser-native Selection; native selection remains available by toggling Select text off. Raster surfaces cannot be selected. Page text readiness/failure is visible.

Verification: eight model/selection tests passed. In Chrome, removed newer Map/WeakMap insertion methods, Promise.withResolvers, Math.sumPrecise and iterator helpers before loading the production modules; the compatibility build restored required methods and both test PDF pages rendered text. Two taps produced the exact passage excerpt and a source link while the native Selection remained empty. This is compatibility simulation, not a physical iPad/WebKit test.

## Writing and document annotation update

Stable pointer-owned stroke sessions avoid board rebuilds and full history snapshots between pen lifts. Unrelated touches cannot end an active Pencil stroke; empty coalesced event lists fall back to the original event. Document tools include zoom buttons, pen, marker, geometric stroke eraser, page comments, and editable highlight colour, opacity, underline and strikethrough. Selection defaults to 10% opacity; highlights to 16%. Annotation coordinates remain page-relative through zoom and are saved in workspace backups.

Verification: all 12 automated tests pass, including 100 repeated stroke sessions, stale/palm pointer isolation, event fallback and segment erasing. Browser checks cover consecutive board strokes, document ink, zoom, undo/redo, erasing, comments, highlight editing and reload persistence. Physical Apple Pencil rapid writing remains unverified. Annotations are workspace overlays, not exported into the original PDF.

## Page space and input recovery

The dark surface beside and below each page accepts ink and text comments. Choose Page + notes in the PDF zoom menu to fit both. Margin annotations use surface=margin and page-relative coordinates; old annotations default to the PDF surface. The right board remains independent. Compact header/navigation/toolbars and a collapsed Colour & style palette recover vertical reading space.

Pen input accepts pen contacts without requiring a mouse-style button value, commits a stale stroke on the next non-touch down, and listens for completion at window level rather than treating lost pointer capture as pen lift. PDF ink is rendered in pixel SVG coordinates, avoiding the prior tiny viewBox/non-scaling stroke combination. These changes address observed code failure paths; physical iPad Pencil verification is still required. Fifteen automated tests pass, including PDF controller missing-up recovery, pen geometry, and palm isolation. Browser verification covers pen on PDF and margins, two board strokes, margin comments, and compact layout.

## Case folders (release 14)

Use the case name in the top bar or the library button to create/select a case.
Each case owns its PDFs, annotations, shared research board, link anchors and
undo history. Changing PDFs within a case retains the board. To connect two PDFs,
select a passage, choose **Link passage**, use **Choose PDF**, select the target
passage and choose **Finish link**. Existing note/ink linking also works.

The stored workspace is now `{format:'margin-cases', version:2, activeCase, cases}`;
each case retains the version-1 project structure and IDs. Legacy work migrates
intact into **Default case**, retaining its old name in `originalName`. Before the
first migration, the original stored record is retained at the projects-store key
`before-case-folders`. PDF bytes still live once per document in the existing
IndexedDB documents store. Backup exports all cases with embedded PDF bytes;
restore validates the complete file before replacing the workspace and also
accepts legacy single-workspace backups. No cloud sync or cross-case linking.

Validation: migration/rehydration/backup integrity, duplicate ownership and
cross-case rejection, stale PDF load cancellation, delayed import ownership and
deferred undo isolation have automated coverage. Browser QA exercised migration,
two-PDF import, cross-PDF link navigation, separate case boards, switching, reload
and all-case backup export. Physical Apple Pencil testing remains device-only;
the successful stylus touch guard is unchanged.

### Write → Text (website release 19)

Select **✎ → Text** in the right-board toolbar and write directly in the large
borderless text note on the board. iPad Scribble recognizes new Pencil writing
in that native text field. There is no separate editor or Done step. Enable
Settings → Apple Pencil → Scribble on the iPad. Select Pen/Marker for ordinary
ink or the arrow tool to pan. Re-selecting Text resumes the selected note (or
the latest text-writing note in that case). Existing note cards can be expanded
this way without replacing their IDs or cross-links.

Text autosaves through the existing case note model. Native text gestures are
enabled only in Text mode; the ink gesture fix is preserved. Case switching
returns to the arrow tool, and each case retains its own text notes. No remote
recognition API was added and existing ink is not OCR-converted. Actual Pencil
recognition requires a physical iPad; desktop QA covers text editing/persistence.

### Text-mode input and zoom fixes (release 20)

Board text fields are read-only outside Text mode, and switching away blurs
native editing synchronously. Pen/Marker/Eraser pass through note bodies to the
ink canvas. The arrow tool retains read-only text selection for cross-links;
choose Text (or add a new note) to edit. Text-mode finger input now uses the
board's pan/pinch handler, while Pencil input stays with Scribble. The board
suppresses browser touch zoom, and Ctrl-wheel over text zooms the board.
Existing text-note dimensions remain stable when changing zoom or tools.
41 tests pass, including mode gating, dimension stability and midpoint-preserving
pinch/cancel tests. Desktop browser verified read-only/pointer routing and zoom
buttons; Apple Pencil recognition and physical iPad pinch require device testing.
