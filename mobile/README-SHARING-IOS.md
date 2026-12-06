# Share SyllaByte with an iPhone tester for free

Build a standalone Release app on your Mac, then send the `.ipa` file to a tester
who installs it using AltStore Classic and their own free Apple account.

The installed app includes its code and assets, including the native PDF reader.
It does not need Metro, your Mac, or a development server to run. This workflow
does not use GitHub Actions, Expo Update, TestFlight, or a paid Apple Developer
membership.

## Requirements

For the person building the app:

- A Mac with Xcode and its iOS SDK installed and ready to use.
- Node.js, npm, and CocoaPods available for the Expo iOS build.
- A local checkout of SyllaByte.

For the tester:

- Their own Mac capable of running AltServer, an iPhone, and a USB cable for setup.
- Their own Apple account. They enter their credentials in AltServer/AltStore;
  they do not need to share them with the person building the app.
- AltServer on their Mac and AltStore Classic on their iPhone. Xcode is not
  required on the tester's Mac.

The current project targets iOS 16.4 or later. For AltServer's current macOS
requirements and any version-specific setup prompts, follow the
[official AltStore macOS installation guide](https://faq.altstore.io/altstore-classic/how-to-install-altstore-macos).
Use **AltStore Classic** for this workflow.

## 1. Prepare the project on the builder's Mac

Open Terminal and change into the repository's `mobile` directory. Run:

```sh
npm install
npx expo prebuild --platform ios
```

Let dependency installation and CocoaPods finish successfully. If Xcode asks you
to accept its license or install additional components, complete those prompts
before continuing.

Prebuild generates or updates the native project from the Expo configuration.
Do not manually edit generated iOS files for this workflow.

## 2. Build an unsigned Release app

Still in `mobile/`, run:

```sh
xcodebuild \
  -workspace ios/SyllaByte.xcworkspace \
  -scheme SyllaByte \
  -configuration Release \
  -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  -derivedDataPath dist/ios-sideload \
  CODE_SIGNING_ALLOWED=NO \
  build
```

Wait for **BUILD SUCCEEDED**. Do not continue packaging if the build fails.

Release mode embeds the JavaScript and assets in the app. Signing is disabled
because AltStore will sign the package with the tester's account when installing.
This is a physical-device build, not an iOS Simulator build.

The app should be at:

```text
dist/ios-sideload/Build/Products/Release-iphoneos/SyllaByte.app
```

Confirm that its embedded JavaScript bundle exists:

```sh
ls -lh dist/ios-sideload/Build/Products/Release-iphoneos/SyllaByte.app/main.jsbundle
```

If it is missing, stop and investigate the Release bundling step. Do not substitute
a Debug app that expects a development server.

See [Expo's local Release build documentation](https://docs.expo.dev/guides/local-app-production/)
for background on native Release builds. The unsigned packaging below is for
AltStore installation, not App Store submission.

## 3. Package the app as an IPA

Run this block from `mobile/` in the same Terminal session. It uses a fresh
temporary directory so old packaged files are not mixed into a new build.

```sh
SYLLABYTE_PACKAGE_DIR="$(mktemp -d)"

mkdir -p "$SYLLABYTE_PACKAGE_DIR/Payload"

ditto --norsrc --noextattr --noqtn --noacl \
  dist/ios-sideload/Build/Products/Release-iphoneos/SyllaByte.app \
  "$SYLLABYTE_PACKAGE_DIR/Payload/SyllaByte.app"

rm -f "$PWD/dist/SyllaByte.ipa"
ditto -c -k --norsrc --noextattr --noqtn --noacl --keepParent \
  "$SYLLABYTE_PACKAGE_DIR/Payload" \
  "$PWD/dist/SyllaByte.ipa"
```

The `--norsrc --noextattr` flags matter: without them macOS adds hidden `._*`
files to the archive (from attributes like `com.apple.provenance`), and AltStore
rejects the IPA as an invalid format. Confirm none slipped in; this should print `0`:

```sh
unzip -l dist/SyllaByte.ipa | grep -c '/\._'
```

The file to send is:

```text
mobile/dist/SyllaByte.ipa
```

Send it using AirDrop, Drive, or another file-sharing method. The tester should
save the actual `.ipa` file to the Files app on their iPhone. The `dist/` folder
is ignored by Git; do not commit build products.

## 4. Install AltStore on the tester's iPhone

On the tester's Mac:

1. Download AltServer using the
   [official macOS installation guide](https://faq.altstore.io/altstore-classic/how-to-install-altstore-macos).
2. Move AltServer to Applications and launch it. Its icon appears in the menu bar.
3. Connect the unlocked iPhone by USB and accept the Trust prompts.
4. Open Finder, select the iPhone, enable **Show this iPhone when on Wi-Fi**, and
   click **Apply**.
5. Click AltServer's menu-bar icon, choose **Install AltStore**, and select the
   iPhone.
6. Sign in with the tester's own Apple account and follow the authentication
   prompts. Follow the official guide if additional setup is requested.

On the tester's iPhone:

1. If prompted to trust the developer, open **Settings → General → VPN & Device
   Management**, select the tester's Apple account under Developer App, and
   complete the Trust/allow prompts.
2. Enable **Settings → Privacy & Security → Developer Mode** and complete the
   restart and confirmation prompts.
3. Open AltStore Classic.

## 5. Install and test SyllaByte

1. Keep AltServer running on the tester's Mac. Connect the iPhone by USB or keep
   both devices on the same Wi-Fi network.
2. In AltStore, open **My Apps**, tap **+**, and choose `SyllaByte.ipa` from Files.
3. Let AltStore sign and install the app. Complete any account or permission
   prompts it presents.
4. Open SyllaByte from the Home Screen.
5. Upload a syllabus, extract and save the course details, and try adding entries
   to its grade calculator.
6. Disconnect from the computer and confirm that the app still opens and the
   saved course and PDF remain available.

The tester should not see “Searching for development servers.” If that appears,
check that they installed this Release IPA rather than an earlier development
build. The finished app runs independently; AltServer is needed for installation
and signing refreshes.

## 6. Refresh signing before seven days pass

Apps installed with a free Apple account expire after seven days. Before that
happens:

1. Run AltServer on the tester's Mac.
2. Connect the iPhone over USB or use the same Wi-Fi network with Wi-Fi syncing
   enabled.
3. Open AltStore → **My Apps** → **Refresh All**.

AltStore attempts background refreshes, but the tester should check the expiry
countdown. Refreshing renews signing; it does **not** download new SyllaByte code.
Free accounts also have a three-app sideloading limit, including AltStore itself.
See [AltStore's app limits](https://faq.altstore.io/altstore-classic/your-altstore)
and [AltServer connection requirements](https://faq.altstore.io/altstore-classic/altserver).

If AltStore itself expires, follow the official instructions to reinstall it
through AltServer without deleting it first. Avoid deleting SyllaByte to resolve
an expiry issue: its courses, grades, and syllabi are stored locally.

## 7. Send an updated version

There are no live or automatic code updates in this setup.

1. On the builder's Mac, repeat the preparation, Release build, and packaging
   steps after changing the app.
2. Send the new `SyllaByte.ipa` to the tester.
3. Have the tester install it through AltStore over their existing SyllaByte app,
   using the same Apple account and app identity. Do not uninstall first.

Keeping the app identity and installing in place is intended to preserve local
data. Verify that existing courses and scores remain after the first update.

## Troubleshooting

- **Build fails:** find the first actual `error:` in the Xcode output. Fix the
  build before packaging; do not send an old IPA as if it were the new build.
- **No workspace:** run `npx expo prebuild --platform ios` from `mobile/` and
  confirm that CocoaPods installation completes successfully.
- **AltStore says the app is in an invalid format:** the IPA probably contains
  `._*` files. Repackage with the flags in step 3 and check the `grep -c` count is `0`.
- **AltServer cannot find the iPhone:** unlock and connect it by USB, accept Trust
  prompts, and check Finder's Wi-Fi syncing setting.
- **App stops opening after a week:** refresh its signing through AltStore and
  AltServer. Rebuilding the app is not normally necessary just to renew signing.
- **Installation fails:** check AltStore's error, app-slot limits, account
  authentication, Developer Mode, and the iPhone's iOS version. See the
  [official troubleshooting guide](https://faq.altstore.io/altstore-classic/troubleshooting-guide).
