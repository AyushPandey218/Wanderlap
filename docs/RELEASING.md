# Releasing Wanderlap

Releases are GitHub releases with a signed APK. The app checks the latest release and offers
the update in-app (Profile → Check for updates, or automatically every few hours).

## One-time setup

### 1. Keep the release key safe
`keys/wanderlap-release.jks` and its passwords sign every release. **Back them up** (e.g. a
password manager or a private drive). If the key is lost, installed apps can't be updated —
riders would have to uninstall and reinstall. Never commit it; `.gitignore` already excludes
`*.jks`, `keystore.properties` and `keys/`.

### 2. GitHub secrets (Settings → Secrets and variables → Actions → New repository secret)

| Name | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | the keystore as base64 (from `keys/GITHUB_SECRETS.txt`) |
| `ANDROID_KEYSTORE_PASSWORD` | keystore password |
| `ANDROID_KEY_ALIAS` | `wanderlap` |
| `ANDROID_KEY_PASSWORD` | key password |
| `VITE_GOOGLE_WEB_CLIENT_ID` | the **Web** OAuth client ID |

### 3. Google sign-in for release builds
In Google Cloud Console add another **Android** OAuth client: package `com.pedalsync.explore`,
SHA-1 of the release key:

```
D3:F7:5C:14:4E:43:8B:5F:FE:D9:11:B5:08:BA:50:1F:70:1A:66:D0
```

(Keep the debug-key client too, for debug builds.)

## Making a release
1. Bump `"version"` in `package.json` (e.g. `0.4.1`). The Android versionCode is derived from it.
2. Add a `## 0.4.1` section to `CHANGELOG.md` — it becomes the release notes.
3. Commit and push to `main`.
4. The **Release** workflow sees a version that hasn't been released yet, tests, builds and signs
   the APK, and publishes release `v0.4.1` (it creates the tag itself). Pushing a tag `v0.4.1`
   or running the workflow from the Actions tab works too.

## Building a release APK on your PC
Create `android/keystore.properties` (not committed):
```
storeFile=../keys/wanderlap-release.jks
storePassword=…
keyAlias=wanderlap
keyPassword=…
```
Then `npm run android:sync` and `cd android && gradlew assembleRelease`.
