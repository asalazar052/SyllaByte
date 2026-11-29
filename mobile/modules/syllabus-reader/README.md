# Syllabus reader

Local PDF text and OCR engine for Expo SDK 58. The reader uses PDFKit/Vision on
Apple and the viewer's existing Pdfium version plus bundled ML Kit on Android.
It sends no PDF, rendered image, or recognized text to a service. English OCR is
the initial configuration. Web and Expo Go display an unavailable state.

## Try it

Build/install a new development client (`npx expo run:ios --device` or
`npx expo run:android --device`). Open Upload, choose a local PDF, then select
**Preview PDF reader** and **Read PDF**. The preview and action are guarded by
`__DEV__`. The production **Extract course details** action uses this reader and
passes its output through a local parser into the course review/save flow.

The preview shows text, source method, span count, page dimensions, elapsed time,
and warnings. **Force OCR on this page** replaces that page's result. This is
useful for misleading text layers or scanned content alongside embedded text.

## Contract

`src/features/pdf-reader/reader` exports `readPdf(uri, options)` and
`readerAvailable`. `readPdf` accepts a cached `file://` URI and optional
`signal`, `onProgress`, `onPage`, and one-based `forceOcrPage`. Results are ordered
pages with text, spans, source method, status, warnings and elapsed time.
A forced-page result contains only that page but retains the document page count.

Span bounds are normalized to the displayed crop box after rotation, with a
top-left origin. Source order is preserved; there is no table reconstruction or
guarantee of natural reading order across columns. Embedded spans are words;
OCR spans are lines. Recognition confidence is nullable and does not measure
semantic accuracy.

Each job gets a private cache copy. Starting a new job cancels and waits for the
previous job's in-flight native page before opening another document. Cancellation
is cooperative between stages/pages; an OCR call already running finishes before
its image and source are released. Dismissal/backgrounding cancels the preview.
Completed results stay only in memory; retry starts again. OS termination can
leave a cache copy until the OS clears it. There is no database migration.

Limits: 25 MiB, 100 pages, 200,000 embedded characters per page, OCR rendering no
larger than 2,048 pixels on its longest edge. Oversized embedded layers fall back
to bounded OCR. Sparse (<20 letters/digits) or corrupted (>5% replacement/control
characters, excluding whitespace) text layers trigger OCR. Dense text plus an
image on the same page requires manual Force OCR in this milestone.

## Checks

```sh
npm run test:pdf-reader
npm run test:course-extraction
node scripts/test-syllabus-viewer.cjs
node scripts/test-merge-migrations.cjs
npx expo lint
npx tsc --noEmit
```

For Apple engine checks on macOS:

```sh
npm run test:pdf-reader:apple
```

This runs the actual shared PDFKit/Vision engine, generates fixtures under `/tmp`,
and benchmarks ten pages. It is a macOS smoke test, not an iPhone performance test.
Apple Vision may require running outside a restricted process sandbox.

Android instrumented tests use the same synthetic fixtures, including bundled
OCR, crop/rotation, blank/mixed pages, password/malformed input, byte/page limits,
and repeated reads. With an emulator/device connected and SDK configured:

```sh
npx expo prebuild --platform android --no-install
cd android
./gradlew :syllabus-reader:connectedDebugAndroidTest
```

For offline verification, disable emulator Wi-Fi/mobile data before installing
the test APK for the first time. Test assets are not bundled into the app.
Native projects are generated; do not edit their files by hand.

Before release, run on physical iPhone and Android hardware and record peak
memory and latency for both ten-page fixtures. Also verify preview dismissal,
background cancellation, production-route redirection, the existing viewer,
and PDF sharing. Emulator/macOS results cannot establish those device behaviors.

## Validation recorded during implementation

- Lint, TypeScript, reader orchestration tests, existing PDF viewer/storage tests,
  and migration/recovery tests pass.
- Production web export passes; native reading is explicitly unavailable there.
- All four Android instrumentation tests pass on the Pixel_4 API 37 emulator
  with both Wi-Fi and mobile data disabled, including first-use bundled OCR.
- The actual PDFKit/Vision engine passes the macOS native suite. Word locations
  are checked against fixture positions, including crop and 90-degree rotation.
  Engines can return different word orders on rotated pages; use bounds for
  future layout analysis rather than assuming identical text order.
- The iOS app and reader module now compile and sign for a physical iPhone using
  a Personal Team. The app was installed; iOS requires the user to trust their
  Developer App profile before its first launch.
- The initial ExpoModulesJSI Swift concurrency build failure is addressed by the
  version-specific postinstall workaround in `scripts/patch-expo-jsi.cjs`, based
  on https://github.com/expo/expo/pull/54073. Remove it once upstream ships the fix.
- Physical-phone UI, OCR accuracy, latency, and peak-memory checks remain
  outstanding until the installed app has been opened and exercised on-device.
