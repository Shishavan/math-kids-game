# Math Kids Game

A playful Persian math-learning game for children, built with TypeScript, Three.js, and Vite. The Android package uses Capacitor to run the web game inside a native Android WebView; this is not a Kotlin rewrite.

## Requirements

- Node.js 22 or newer
- pnpm 10.18.0 (as declared by the project)
- JDK 21
- Android Studio and Android SDK Platform 36, including Build Tools and Platform Tools

The Android app targets API 36 and supports Android API 24 and later.

## Setup

```bash
git clone https://github.com/Shishavan/math-kids-game.git
cd math-kids-game
pnpm install --frozen-lockfile
```

The usual web commands are:

```bash
pnpm dev
pnpm build
pnpm test
```

## Android

Build a debug APK:

```bash
pnpm android:debug
```

The expected output is `android/app/build/outputs/apk/debug/app-debug.apk`. A debug APK is for testing, not store release.

To synchronize the web build and open the Android project in Android Studio:

```bash
pnpm build
pnpm exec cap sync android
pnpm exec cap open android
```

An unsigned Android App Bundle can be requested with:

```bash
pnpm android:aab:unsigned
```

Google Play distribution requires a release-signed AAB. Keep signing keys and passwords out of Git; configure them securely in Android Studio or CI.

## Assets

The four idle companion models used by the app are in `public/companions/`. The additional model source assets are in `public/assets/models/`.

## Import/build notes

The source and assets were restored from the files available in the referenced project task. That file export did not include every project helper or native wrapper file. In particular, `package.json` and `vite.config.ts` reference helper scripts under `scripts/manus-game-assets/`, `scripts/manus-tuning/`, and `scripts/check-size.mjs` that were not present in the export; the Android export also lacks some standard Gradle wrapper/project files. Therefore, the repository contents are uploaded, but a clean install/build from this GitHub repository has not been verified and may require restoring those omitted files.

The Android build guide is in [`docs/ANDROID_BUILD.md`](docs/ANDROID_BUILD.md). It reports that no APK/AAB was produced in the source environment. Also note that the guide describes Capacitor 8.7.1, while `package.json` declares Capacitor 9.2.x; verify/update the guide and native wrapper before building. The configured Android application ID is `com.adadworld.numberworld`; confirm ownership and uniqueness before store publication.
