# Build 28 — Notebook sections and expanded pen sizes

The right panel now has a compact **Notebook** dropdown, **+ Section**, and **Rename** above its drawing tools. Each section is an unrestricted canvas: pan left/right/up/down, pinch to zoom, and write anywhere. There is no fixed paper width or page boundary. Each case has an independent notebook shared across all PDFs in that case.

Existing cases keep all handwritten strokes, typed notes and link IDs unchanged under **Original Notes**. Empty cases start with **Case Notes**. Add and name sections such as Evidence, Arguments or Hearing Notes as needed; no automatic section clutter. Sections remember their own pan/zoom position. Notebook content remains in the same case-wide record store; section IDs control visibility. Changing section does not change the PDF page.

PDF links to handwriting or typed notes automatically select the containing section. The existing Back control restores the previous section and location. You may start a PDF link, change notebook section, then choose a destination there. Section changes are blocked during an active stroke/gesture. Deferred live ink is prevented from drawing into a newly selected section. The existing drawing, coalesced input, lasso and pinch implementations are retained.

Choose from **0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12 px** in either the notebook or PDF stroke-size dropdown. These are base sizes at 100% zoom, not physical millimetres. Pen and marker retain separate color/size settings in the session. The existing marker width multiplier remains unchanged. Existing strokes keep their original widths.

## Data

Optional case.notebook version 1 stores section IDs/names, the original section, active section and remembered views. The case viewport holds the current view. Original items need no changes; new cards/strokes have a section ID. Backup all cases / Restore cases includes all sections and retains their IDs. Old backups open in Original Notes. Unknown/missing section references are rejected on restore. PDF IDs are remapped as before; notebook IDs are stable. No remote service, account or internet is required by this feature.

This first version supports creating, switching and renaming sections. It does not add section deletion or moving existing notes between sections. Original Notes remains editable. Use the latest build when restoring a multi-section backup; older builds do not understand section visibility.

## Install and test on iPad

Back up all cases outside Margin first. Extract the ZIP, open Terminal inside Margin-iOS, then:

    npm ci
    npm run ios:sync
    npm run ios:verify
    npm run ios:open

In Xcode keep your existing signing team and bundle ID in.lakshitgaur.margin. Select your unlocked iPad and Command-R. Install over the app; do not delete it.

1. Open a populated case: confirm Original Notes contains the existing handwriting, typed notes and link symbols.
2. Add Evidence; write and pan in all four directions. Add Arguments; confirm it is blank. Return to Evidence and verify its writing and zoom/pan position.
3. Test fine and thick sizes in both PDF and notebook pen/marker tools. Test rapid successive Pencil strokes, lasso, erase, text writing, finger pan and pinch.
4. Link a PDF passage to a note in Evidence; switch to Arguments, then follow that PDF link. Confirm Evidence opens at its note. Test Back.
5. Switch sections immediately after a pen stroke ends; confirm no ink appears in the wrong section. Test undo/redo across sections.
6. Wait for Saved on device, relaunch, and confirm section names, ink, links and view survive. Open another case and confirm independent sections.
7. Export Backup all cases. Test restore on a disposable installation or only after making an external backup (restore replaces all current cases). Confirm sections and cross-links survive.
8. Repeat writing and switching in airplane mode. Case Review remains accessible and unchanged.

Validation: 92 Node tests, including real navigation/Back, original-content preservation, unrestricted viewports, independent cases, incremental persistence, backup round-trips and existing Pencil/storage regressions. Capacitor sync and asset verification passed. Physical iPad gestures, native UI and Xcode compilation are not verified here. Browser execution remains unavailable due Chromium socket restrictions in this environment. No public website deployment was performed.
