# Margin architecture

Margin is an offline-first document workspace packaged for iPhone and iPad with
Capacitor. It has no application server or remote API. Documents, notes,
handwriting, links, and backups remain on the device.

## Directory map

- `apps/web/src/` — browser and Capacitor web application source
- `ios/` — Xcode project and native shell
- `packages/converters/src/` — DOCX and review-report converter sources
- `tools/scripts/` — build, staging, and iOS verification tools
- `tests/` — Node and browser regression tests
- `docs/` — product and implementation guides

Generated directories such as `www/` and
`ios/App/App/public/` must not be edited. They are recreated by
`npm run build`.

## Web application domains

- `shared/` — IDs, geometry, gestures, navigation helpers, native bridges
- `features/cases/` — case library, case metadata, notebooks, review workflow
- `features/documents/` — PDF loading, rendering, annotations, backups
- `features/board/` — handwriting, lasso, links, visibility, undo
- `vendor/` — local third-party browser bundles and fonts

The source tree is intentionally framework-free. JavaScript modules express
domain boundaries; each feature owns its data and UI concerns.

## Runtime data flow

```text
DOM and pointer events
  -> app shell
  -> feature controller
  -> case/domain model
  -> IndexedDB record store
  -> saved case state
```

PDF and Word document bytes are stored separately from lightweight case records
in IndexedDB. Exported backups remain a compatibility format independent of the
incremental on-device representation.

## Build flow

```text
npm ci
npm run build
npm test
npm run ios:sync
npm run ios:verify
npm run ios:open
```

`npm run build` bundles converter dependencies and stages the web application
for browser and iOS use.
