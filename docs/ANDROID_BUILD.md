# Android demo build

Run `npm run build` followed by `npm run build:apk`. The APK is written to `ISEKAI-demo.apk` in the project root. The script uses the checked-in WebView host template under `android-apk/build/base.apk`, embeds `dist/index.html`, copies every authored asset `exports/` directory and the creature manifest, then signs and verifies the package with Java's `jarsigner`. This keeps all runtime GLBs together and avoids packaging Blender sources or review renders.

The persistent local signing key is created at `android-apk/signing/isekai-demo.keystore` on the first run. Keep it locally for subsequent installs; it is ignored by Git and must not be published. `npm run build:apk` creates `ISEKAI.apk` with package id `com.buddyapps.isekai` and label `ISEKAI: Rebirth`. This is a sideload build, not a Play Store release. This environment has no Android SDK, `adb`, `aapt`, `zipalign` or `apksigner`, so device installation and Package Manager validation remain unverified.

## Installation conflict with the earlier package

An APK cannot update an installed copy if its signing certificate differs. A clean install avoids that update-signature check. The local build key must be retained for future updates; losing it requires a new uninstall for existing installations. Uninstalling can erase local save data.

When Android build tools are available, the APK script uses `zipalign` and `apksigner` for aligned v2/v3 signing. Here it falls back to Java `jarsigner` and patches `targetSdkVersion` to 28 so v1-only signing remains acceptable to Android versions that support the app's `minSdkVersion` 26. ZIP integrity and JAR signature checks do not prove installation; verify with Android Package Manager on a device before release.
