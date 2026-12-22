# Math Kids Game

A playful math-learning game for children, built with TypeScript, Three.js, and Vite. The Android package uses Capacitor to run the web game inside a native Android WebView; this project is not a Kotlin rewrite.

## Requirements

- Node.js 22 or newer
- pnpm
- JDK 21
- Android Studio and Android SDK Platform 36, including Build Tools and Platform Tools

The Android app supports Android API 24 and later. The project’s compile and target SDK levels are API 36.

## Setup

Clone the repository and install dependencies from the project root:

```bash
git clone https://github.com/Shishavan/math-kids-game.git
cd math-kids-game
pnpm install --frozen-lockfile
```

Build the web game:

```bash
pnpm build
```

## Android

Build a debug APK:

```bash
pnpm android:debug
```

The expected output is `android/app/build/outputs/apk/debug/app-debug.apk`. The debug APK is for testing and is not suitable for store release.

To synchronize the web build with the Android project and open it in Android Studio:

```bash
pnpm build
pnpm exec cap sync android
pnpm exec cap open android
```

To build an unsigned Android App Bundle:

```bash
pnpm android:aab:unsigned
```

An unsigned AAB is not ready for Google Play. Store distribution requires a release-signed bundle. Keep signing keys and passwords out of Git; configure them securely in Android Studio or CI.

## Project status

The Android wrapper and build configuration were prepared in the source task, and the web build and 87 tests passed there. An APK/AAB was **not** produced in that environment because the Android SDK and a usable Java compiler toolchain were unavailable. Run the Android commands above on a host configured with the required JDK and Android SDK, then verify the generated artifact before distributing it.

The configured Android application ID is `com.adadworld.numberworld`. Confirm ownership and uniqueness before publishing an app under that ID.
