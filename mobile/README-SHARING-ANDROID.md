# Share SyllaByte with an Android tester for free

Build a standalone Release APK on your computer, then send the `.apk` file to a
tester who installs it directly on their Android phone. No Google Play account,
paid developer membership, or app store is involved.

The installed app includes its code and assets, including the native PDF reader.
It does not need Metro, your computer, or a development server to run. Unlike the
iPhone workflow, there is no signing expiry and no companion app to keep running.

## Requirements

For the person building the app:

- A computer (macOS, Linux, or Windows) with Node.js and npm.
- **Android Studio** with its Android SDK installed, or an equivalent standalone
  Android SDK. Gradle needs it to compile the native code.
- A JDK compatible with the project's Android Gradle Plugin. The JDK bundled with
  Android Studio works; if Gradle complains about the Java version, point
  `JAVA_HOME` at Android Studio's bundled JDK.
- A local checkout of SyllaByte.

For the tester:

- An Android phone. The app's minimum Android version comes from Expo's template
  for the project's Expo SDK; check `minSdkVersion` in
  `mobile/android/build.gradle` (generated in step 1) if a tester's phone is old.
- A way to receive a file: Google Drive, email, a messaging app, or a USB cable.

## 1. Prepare the project

Open a terminal and change into the repository's `mobile` directory. Run:

```sh
npm install
npx expo prebuild --platform android
```

Prebuild generates or updates the native `android/` project from the Expo
configuration. The `android/` folder is ignored by Git. Do not manually edit
generated Android files for this workflow; change `app.json` or a config plugin
and re-run prebuild instead.

If Gradle cannot find the SDK, create `android/local.properties` containing the
path to it (Android Studio shows it under **Settings → Languages & Frameworks →
Android SDK**), for example:

```properties
sdk.dir=/Users/you/Library/Android/sdk
```

## 2. Build the Release APK

Still in `mobile/`, run:

```sh
cd android
./gradlew assembleRelease
cd ..
```

On Windows, use `gradlew.bat assembleRelease`.

The first build downloads Gradle and dependencies and can take several minutes.
Wait for **BUILD SUCCESSFUL**. Do not send anything if the build fails. Find the
first actual `error:` or `What went wrong` message in the output and fix that
first.

The APK is at:

```text
android/app/build/outputs/apk/release/app-release.apk
```

Release mode embeds the JavaScript bundle and assets in the app. Confirm the
bundle is inside the APK:

```sh
unzip -l android/app/build/outputs/apk/release/app-release.apk | grep index.android.bundle
```

If nothing prints, stop and investigate the Release bundling step. Do not
substitute a Debug build; it expects a development server and will show an error
screen on a phone that cannot reach your computer.

### Optional: build a smaller APK

By default the APK contains native code for four CPU architectures. Nearly every
phone made in the last several years is `arm64-v8a`. To produce a much smaller file
for those phones:

```sh
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
cd ..
```

Very old 32-bit phones will not be able to install that smaller APK. When unsure,
use the default build.

## 3. Understand the signing key

The Release build in the generated project is signed with the **debug keystore**
(`android/app/debug.keystore`). That is fine for sideloading, but:

- The APK **cannot be uploaded to the Google Play Store**. Play requires a release
  keystore you generate and keep.
- Android only installs an update over an existing app when both APKs are signed
  with the **same key**. Prebuild writes the same debug keystore each time, so
  rebuilds should update in place. If an update is rejected as a conflict, the
  keys differ; see "Send an updated version" below.
- Copy `android/app/debug.keystore` somewhere safe if you ever delete `android/`
  and want to be certain future builds keep the same signature.

## 4. Send the APK

Rename it to something recognisable and share it:

```sh
cp android/app/build/outputs/apk/release/app-release.apk dist/SyllaByte.apk
```

The `dist/` folder is ignored by Git; do not commit build products. Send
`mobile/dist/SyllaByte.apk` using Google Drive, email, a messaging app, or USB.

Some messaging apps and email clients rename or block `.apk` attachments. If the
tester's phone does not recognise the file, send it from Drive instead, or zip it
and have them unzip it.

## 5. Install on the tester's phone

1. Open the downloaded `SyllaByte.apk` from the **Files** or **Downloads** app, or
   tap it in the browser's download notification.
2. Android will say installs from this source are blocked. Tap **Settings** and
   enable **Allow from this source** for the app being used to open the file
   (Chrome, Files, Drive, and so on). On older Android versions, this is the
   **Install unknown apps** or **Unknown sources** setting instead.
3. Go back and tap **Install**.
4. If **Google Play Protect** shows "Blocked by Play Protect" or "App not
   scanned", tap **More details → Install anyway**. This warning appears because
   the app is not distributed through Play and is signed with a debug key.
5. Tap **Open**, or find SyllaByte in the app drawer.

The tester can switch off **Install unknown apps** for that source again once the
install finishes.

## 6. Test SyllaByte

1. Open SyllaByte from the app drawer.
2. Upload a syllabus, extract and save the course details, and try adding entries
   to the grade calculator.
3. Turn on airplane mode, force-close the app, and reopen it. The saved course and
   PDF should still be available.

The tester should not see "Searching for development servers" or a red error
screen. If they do, they installed a Debug build rather than this Release APK.

## 7. Send an updated version

There are no live or automatic code updates in this setup.

1. On the builder's computer, repeat the preparation, Release build, and sending
   steps after changing the app.
2. Before building an update that should replace an installed copy, raise
   `android.versionCode` in `app.json` (for example `2`, then `3`) and re-run
   `npx expo prebuild --platform android`. Android refuses to install a package
   whose `versionCode` is not higher than the installed one. The generated project
   currently starts at `versionCode 1`.
3. Send the new `SyllaByte.apk`. The tester opens it and taps **Update** or
   **Install** over the existing app. Do not uninstall first.

Keeping the same package name and signing key, and installing in place, is
intended to preserve local data. Verify that existing courses and scores remain
after the first update. **Uninstalling the app deletes its courses, grades, and
syllabi**, because they are stored locally on the phone.

## Troubleshooting

- **Build fails with an SDK error:** create `android/local.properties` with
  `sdk.dir` as shown in step 1, and confirm the Android SDK is installed through
  Android Studio's SDK Manager.
- **Build fails with a Java version error:** set `JAVA_HOME` to Android Studio's
  bundled JDK and re-run `./gradlew assembleRelease`.
- **No `android/` folder or Gradle wrapper:** run
  `npx expo prebuild --platform android` from `mobile/`.
- **"App not installed":** usually a signing mismatch with an existing copy, or a
  `versionCode` that is not higher than the installed one. If the tester has an
  earlier build signed with a different key, they must uninstall it first, which
  deletes local data. Export or note anything important before doing so.
- **"There was a problem parsing the package":** the download is incomplete or the
  file was altered in transit. Resend it, preferably through Drive or USB.
- **Install is blocked entirely:** a work or school managed phone may forbid
  sideloading. Use a personal phone.
- **App opens to a development server error:** the tester has a Debug or
  development build installed. Remove it and install the Release APK.
- **App is large:** build only `arm64-v8a`, as described in step 2.
