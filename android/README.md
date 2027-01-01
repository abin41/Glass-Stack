# Glass Stack — Android app

Native Android wrapper for Glass Stack: a single Java Activity with a
fullscreen, hardware-accelerated WebView running the self-contained game
offline from `app/src/main/assets/index.html`.

- Package: `com.abinabraham.glassstack`
- minSdk 24, target/compile SDK 36
- Landscape (`sensorLandscape`), immersive fullscreen, keep-screen-on
- External links (About → GitHub) open in the browser
- Back button: WebView history first, then double-press to exit
- Release build is debug-signed for direct sideload installation

## Build

Requirements: JDK 17 and the Android SDK (API 36).

```bash
cd android
./gradlew :app:assembleRelease
```

The APK is generated at:

```text
app/build/outputs/apk/release/app-release.apk
```

To update the bundled game, replace
`app/src/main/assets/index.html` with the latest exported Glass Stack
HTML file, bump `versionCode`/`versionName` in `app/build.gradle.kts`,
and rebuild.
