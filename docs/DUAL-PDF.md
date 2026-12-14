# Build 30 usage and installation

## Install on your iPad

1. Export a current backup from Margin. Keep the existing app installed.
2. Extract this ZIP into a new folder. Open Terminal in its `Margin-iOS` directory.
3. Run:

```sh
npm ci
npm run ios:sync
npm run ios:verify
npm run ios:open
```

4. In Xcode keep your existing signing Team and bundle identifier (`in.lakshitgaur.margin` if unchanged). Connect and unlock the iPad, select it as the run destination, and press Command-R. Do not delete the installed app to update it.
5. No npm command is needed on the iPad. First-time dependency installation requires internet; cases and these features work locally afterwards.

## Use

Home scrolls vertically with a finger when the folders exceed the screen height. The workspace still owns its existing drawing and gesture surfaces.

In the right notebook toolbar, the new colour selector offers **App theme**, **Light yellow**, and **White**. The choice belongs to each notebook section and is included in saves and backups. It does not recolour handwriting or change the separate Dotted/Ruled/Plain pattern choice. Choose suitably contrasting ink for white paper.

Above the left PDF reader, tap **＋ Second PDF**. Select any PDF in this case using the second pane's document dropdown. Choose **Top and bottom** or **Side by side** and drag the circular handle between them. Each PDF has its own page navigation, scroll, pinch/zoom, text selection, pen, marker, eraser, link spot, comments, mark editing and search. Use the shared passage action bar to highlight, send an excerpt or make a cross-link from whichever pane you selected in. Both PDFs use the existing common notebook. Close the second pane with ×.

Annotations and links from both panes are saved in the same existing case collections and included in normal backups. The second pane's open document, split ratio and orientation are session view state; returning Home/relaunching does not restore the two-pane arrangement. Each reader retains the existing bounded page rendering; displaying two complex PDFs can use more memory than one.

## iPad acceptance checks

- Create enough cases to exceed one Home screen. Finger-swipe from folder cards and empty spaces, reach the final folder, and open it. Repeat portrait/landscape.
- Open two different PDFs. Scroll/pinch one and confirm the other stays in place. Try both layouts and resize in both directions. Close and reopen the second pane.
- Draw rapid Pencil letters, highlight text, erase and add a comment in each pane. Try Undo/Redo. Select a scanned-page link spot as well.
- Cross-link a passage in each PDF to handwritten and typed notes. Follow the links and confirm the correct document/page opens. Also create a link between the two PDFs.
- Open the same PDF in both panes; new annotations should appear in both. Switch documents and cases and confirm ink remains with its source PDF/case.
- Try each notebook colour and pattern combination. Switch sections, close/reopen the app and confirm the colour persists.
- Export a backup and verify it by restoring into a separate disposable installation/browser profile. Restore replaces destination data, so do not test it over newer working cases.

## Verification and limitations

97 Node tests passed, including second-reader document ownership, stale-load cleanup, divider pointer cleanup, shared annotation data, and colour persistence through incremental storage/backup restore. Existing handwriting, selection, lasso, link, deletion and restore regression tests passed. Web build, Capacitor iOS sync and asset verification passed.

The automated browser suite could not start because this environment lacks a working Chromium executable. The controller tests use a lightweight DOM harness and do not establish visual or iPad gesture correctness. No Xcode build or physical iPad test was possible here. No public website was deployed.

Canonical web application files are in `dist/`; `npm run build` generates `www/`, and `npm run ios:sync` bundles it into the native project. These generated copies are omitted from the source ZIP. Dependencies and private user documents are also omitted.
