# Synthetic PDF reader fixtures

These documents contain invented course information. Generate them on macOS with:

```sh
xcrun swiftc modules/syllabus-reader/ios/PdfReader.swift scripts/native-pdf-reader/main.swift -o /tmp/syllabyte-native-reader-test
/tmp/syllabyte-native-reader-test /tmp/syllabyte-pdf-fixtures
```

The native test generates and checks embedded text, image-only text, mixed pages,
blank pages, a 90-degree rotated/cropped page, columns/table positions, password
protection (`syllabyte-test`), malformed/empty input, 101 pages, and 10-page
benchmark documents. It intentionally includes invalid files.

Expected phrases in `embedded.pdf` and `scan.pdf`:

- CS 240 Data Structures
- Fall 2026 - Professor Alex Morgan
- Midterm exam October 16 at 10:00 AM

Coordinates use the displayed crop box. In the embedded fixture, the first line
starts at x=50 pt near the top of a 612 x 792 pt page. In the rotated/cropped
fixture, the displayed dimensions are 742 x 562 pt and the text is vertical near
the right edge. Column/table fixtures preserve positions; no table reconstruction
is expected.

The Android instrumented tests load this directory as test assets only. They are
not bundled in the shipping app. Run from a generated Android project with a
connected device/emulator:

```sh
cd android
./gradlew :syllabus-reader:connectedDebugAndroidTest
```

Disable emulator Wi-Fi and mobile data before the first test install to verify
bundled OCR works offline. Mac and emulator timings do not establish phone
performance. Real iPhone/Android memory and latency measurements remain required.
