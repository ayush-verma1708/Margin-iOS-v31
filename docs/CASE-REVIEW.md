# Case Review Workflow — build 27

Open any case from Home. Tap **Case Review** in the workspace's top bar (beside Focus / the three-dot menu). Tap **Workspace** to return to your PDFs and notes. This is optional: old cases acquire an empty review only when opened. It is a manual review aid, not automated extraction or legal analysis.

## Use

- Expand Document Register and tap **Add all case PDFs**. Repeating this does not duplicate registered PDFs. Use Add entry for missing documents. Record the document range, reading status, first and completeness passes, observations and questions. Completion is an explicit reviewer decision; pass dropdowns do not automatically mark an entry complete.
- Add entries under Judicial Orders, Applications & Objections, Evidence, Issues & Grounds and Follow-up. Use the PDF dropdown and a one-based physical PDF page number for each reference. Paragraph and printed page references belong in the written fields. Open reference returns to that location in the existing reader. Add separate entries when more than one clickable pinpoint is needed. Linked documents/authorities fields also support free text.
- Entries can be edited, completed, moved up/down and deleted with inline confirmation. Deleting an entry does not delete a PDF, annotation or note.
- The dashboard counts completed document entries, pending document entries plus unregistered PDFs, and incomplete Issues/Follow-up entries. A pending document includes a manually registered missing document.
- All ten Final Audit boxes must be checked for automatic Ready for Senior Review. Unchecking one removes automatic readiness. Manual override is visibly labelled, with an optional reason, in the UI and report. This is reviewer attestation, not an automated finding that the file is complete.
- Senior Brief has editable overview, procedural history, three arguments, adverse facts, anticipated questions and key references.
- Export PDF creates a paginated, selectable-text PDF locally. Print report exports an HTML document: open it in a browser and Print. On iOS, use the native share sheet to save the file. The HTML report preserves text not supported by the bundled PDF font. PDF export fails visibly rather than silently removing unsupported characters. No DOCX report export.

## Data and compatibility

Review is optional `case.review`, schema version 1. No new database or remote services. It uses existing IndexedDB case metadata and Backup all cases / Restore cases. Restore remaps review PDF IDs together with annotation references. Missing/deleted PDF references remain visible and can be reassigned; their review text is kept. Cross-case references and malformed workflows are rejected on restore. Drawing undo does not undo review edits. Reports are readable snapshots; use Backup all cases to transfer editable reviews.

No Pencil, selection, annotation, lasso, zoom or cross-link handlers were changed. The PDF scrollbar moved from the divider edge to the left edge. Header reduced from 44 to 40 px, PDF heading from 38 to 34 px and note tools from 42 to 38 px. Large touch controls remain in the review screen.

## Update on iPad

1. In the installed Margin, export **Backup all cases** and save it outside the app.
2. Extract the updated source ZIP on your Mac. Open Terminal in its Margin-iOS folder.
3. Run `npm ci`, `npm run ios:sync`, `npm run ios:verify`, then `npm run ios:open`.
4. If npm warns that esbuild's install script was blocked, use your npm's `npm install-scripts approve esbuild`, then `npm rebuild esbuild`, before syncing.
5. In Xcode keep your original signing team and bundle ID `in.lakshitgaur.margin`. Select the connected, unlocked iPad and press Command-R. Install over the existing app; do not uninstall it.

## Acceptance checklist

Use a disposable case with two small PDFs first.

- [ ] Open Case Review and confirm empty entries; register both PDFs twice and confirm only two entries.
- [ ] Add a missing document; edit, reorder, complete and delete entries.
- [ ] Pick PDF B page 2 from an order entry. Open reference and verify PDF B/page 2 in the reader.
- [ ] Return to review, wait for Saved on device in the workspace menu, close/relaunch the app and confirm fields/audit marks survived.
- [ ] Open another case and confirm its workflow is empty/independent.
- [ ] Tick all audit boxes; confirm Ready. Untick one; confirm not ready. Enable override; confirm warning in report.
- [ ] Export PDF and HTML, open them in Files/browser, check long fields, page references and printable checklist.
- [ ] Back up all cases. Test restore only on a separate test installation or after saving a verified external backup: restore replaces all cases. Confirm both review data and PDF references survive.
- [ ] Delete a test PDF: review text remains, its reference reports missing rather than opening another document.
- [ ] After closing review, test rapid Pencil strokes, lasso, highlight/text selection, cross-links, PDF pinch/scroll and board pan/zoom.
- [ ] Test the scrollbar at the left edge and narrow iPad layouts, including the on-screen keyboard and Apple Pencil Scribble in review fields.
- [ ] Repeat review editing/export in airplane mode.

## Verification

88 Node tests passed, including persisted review data, backup parsing, real restore remapping, readiness, PDF generation/pagination and existing ink/cross-link/storage regressions. Capacitor sync and native asset verification passed. Browser tests are included but could not run: Chromium launch fails with `socket() failed: Operation not permitted` in this environment. Xcode build, actual WKWebView UI/gestures and native share sheet need the iPad checks above. No public website was deployed by this source release.
