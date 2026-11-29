# Welcome to your Expo app 👋

For physical iPhone and Android setup, follow the
[project's device instructions](../README.md#running-on-a-physical-iphone).
The app runs in **Expo Go**; start it with `npx expo start --go` and scan the QR
code on your phone. The **embedded PDF viewer and on-device PDF reader** require a development
build because Expo Go does not include their native dependencies.

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Testing the PDF reader on an iPhone

1. Sign in to your Apple Account in Xcode settings. Connect and pair your iPhone
   by USB, unlock it, and accept the Trust prompt.
2. Enable **Settings > Privacy & Security > Developer Mode** on the phone and
   follow the restart prompts. Pair with Xcode first if that setting is missing.
3. From `mobile/`, install dependencies and build/install the app:

   ```sh
   npm install
   npx expo run:ios --device
   ```

4. Choose your iPhone. If iOS reports an untrusted developer after installation,
   open **Settings > General > VPN & Device Management**, select your Apple ID
   under **Developer App**, and follow the Trust/allow prompts. Then open SyllaByte.
5. Keep the Mac and phone on the same Wi-Fi and allow the app's local-network
   permission when prompted.
6. In SyllaByte, open **Upload > Choose PDF > Extract course details**. Review the
   suggestions and source snippets, correct missing fields, then confirm to save.
   **Preview PDF reader > Read PDF** remains available for text diagnostics in
   development builds.

For later sessions, open the installed SyllaByte app after starting:

```sh
npx expo start --dev-client --lan
```

Keep the development server running. If LAN connectivity fails, use `--tunnel`
in place of `--lan` and scan the new QR code.

The app currently uses local reminders only. Remote push is disabled in the
`expo-notifications` plugin, so the iOS build does not request the APNs capability
that Personal Teams cannot provision. The local config plugin also removes an
APNs entitlement left by an earlier prebuild. After changing native config, run
`npx expo prebuild --platform ios --no-install` before rebuilding.

`npm install` applies a temporary, version-specific ExpoModulesJSI 58.0.23
workaround for the Xcode 26.2+ Swift pointer-isolation compiler error. The
postinstall script documents the upstream fix and reapplies the workaround after
installing dependencies.

## Course extraction

**Extract course details** reads the selected PDF locally, applies a
rules-based parser, and opens the review form with course information, instructor
contacts, class/office hours, dated events, and materials. Review is always
required before anything is saved. Suggestions include source-page snippets.

The parser supports five-digit cross-listed course codes, wrapped course titles
and book citations, and labelled fields sharing a line. A class time missing
AM/PM can be confirmed by another passage with matching days and clock times.
Instructor contacts are kept separate from teaching-assistant contacts. Different
office-hour windows are flagged for review because the form stores one shared
range. Materials stop at section boundaries to avoid importing policy prose.

Explicit English month names, ISO dates, and unambiguous slash dates are supported.
A semester printed in the PDF can supply a missing year for an in-term date.
Ambiguous numeric dates, relative deadlines, conflicting dates, and date ranges
start excluded until you choose the correct dates. Missing fields remain blank.
Complex layouts and unrecognized wording may need manual corrections; check the
original syllabus for omissions. Processing is cancelled if the app backgrounds.

Newly saved courses use real-data styling, with included events saved to Calendar.
The parser uses no language model or external service. On the installed iPhone
development build, JavaScript changes only need a reload, not a native rebuild.

Run `npm run test:course-extraction` for parser and extraction workflow checks,
including an anonymized regression fixture from a reported syllabus and variants
covering conflicting times, missing contacts, and material-section boundaries.

## Grade calculator

Course extraction also suggests grading categories and percentage weights, with
source excerpts in course review. Saving the course creates its calculator.
Open a course's **Grade calculator** card and enter total earned and possible
points per category. Points stay in a draft while you type and save locally when you finish a field or tap Done. Blank categories
are excluded, while zero earned points counts. The current average uses the
weights of categories with scores; it does not measure how much work is finished.

For an existing course, use **Read weights from syllabus** to review weights
from its retained PDF. **Edit weights** supports corrections and manual setup
without clearing points in retained categories. Weights must total 100% before
a grade appears. Nested stage/exam totals are not counted twice when explicitly
identified. Conflicting or missing weights require correction. Special grading
rules are shown as notes when detected; apply their adjustments to entered points.

Run `npm run test:grades` for parser and calculation checks. Storage, migration,
and score-preservation checks run with `node scripts/test-syllabus-viewer.cjs`.

## Get started

1. Install dependencies

    ```bash
    npm install
    ```

2. Start the app

    ```bash
    npx expo start
    ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **src/app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **example** directory and create a blank **src/app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
