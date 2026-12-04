# Google sign-in + Google Sheets setup

Wanderlap saves each rider's journey to a spreadsheet in **their own Google Drive**. It only
asks for the `drive.file` permission, so it can see the one spreadsheet it creates and
nothing else. Everything here is free.

## 1. Create a Google Cloud project
1. Open https://console.cloud.google.com/ and create a project (e.g. "Wanderlap").
2. **APIs & Services → Library**: enable **Google Sheets API** and **Google Drive API**.

## 2. OAuth consent screen (Google Auth Platform)
1. **Branding**: app name `Wanderlap`, your email as support and developer contact.
2. **Audience**: User type **External**.
   - While it is in *Testing*, add every Google account that will sign in under **Test users**.
   - `drive.file` is a non-sensitive scope, so you can press **Publish app** without Google's
     verification review. Do this once it works: in Testing mode Google asks testers to
     sign in again every 7 days.
3. **Data access**: add the scope `.../auth/drive.file`.

## 3. OAuth client IDs (APIs & Services → Credentials → Create credentials → OAuth client ID)
1. **Android** client
   - Package name: `com.pedalsync.explore`
   - SHA-1: `CC:9F:2E:E4:E9:08:90:BC:0B:60:80:5F:FC:35:AE:2A:B4:3F:71:13`
     (the project's debug key, `android/app/wanderlap-debug.keystore`; check with
     `keytool -list -v -keystore android/app/wanderlap-debug.keystore -storepass android`)
   - Release builds signed with another key need a second Android client with that key's SHA-1.
2. **Web application** client — no origins needed for the Android app. (For testing in a
   browser, add `http://localhost:5173` under *Authorized JavaScript origins*.)
   Copy its **Client ID**.

## 4. Put the Web client ID in the app
Create a file `.env.local` in the project folder:

```
VITE_GOOGLE_WEB_CLIENT_ID=1234567890-abc123.apps.googleusercontent.com
```

Then build as usual (`npm run build`, `npx cap sync android`, build the APK). Use the **Web**
client ID here, not the Android one.

## Troubleshooting
- `[28444] Developer console is not set up correctly`: the package name or SHA-1 in the
  Android client doesn't match the installed APK, or the Web client ID is wrong. Changes can
  take a few minutes (sometimes hours) to apply.
- "Access blocked: app not verified / not a test user": add the account under Test users,
  or publish the app (step 2).
- The phone needs a Google account added in Android Settings.
