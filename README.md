# Wanderlap

A 365-day indoor cycling journey. Connect an FTMS bike over Bluetooth, and every day the app gives you one real-world route to ride — with live, Tesla-style 3D navigation and WebGL glass UI.

The Bluetooth bike connection and ride tracking come from my earlier project, PedalSync.

## How the journey works
- **Your own Day 1.** Each rider's journey starts the day they begin and runs to Day 365.
- **One route a day.** Today's route is picked at random from the current stage's pool and saved, so reopening the app never changes it. Routes you've ridden aren't repeated.
- **Unfinished days carry over.** A day only counts when its whole route is ridden. At most one new day unlocks per calendar day.
- **Getting harder.** 26 stages of 14 days (the last has 15). Difficulty is distance only: about 3 km in Stage 1 up to about 30 km in Stage 26.

## Screens
Welcome (Google sign-in) · Today · Ride (live navigation) · Ride complete · Journey · Stats · All rides · Ride detail · Profile.

## Tech (all free)
| Part | Tool |
|---|---|
| App | React 18 + Vite, packaged for Android with Capacitor 8 |
| Bike | `@capacitor-community/bluetooth-le` (Android) / Web Bluetooth, FTMS Indoor Bike Data |
| Map | MapLibre GL JS 6 with OpenFreeMap vector tiles (no API key), custom night style, 3D buildings |
| Glass | Custom WebGL2 renderer (`src/glass/`): refraction, blur, chromatic edge, rim light. Pop-up sheets use CSS backdrop blur because they sit above page text |
| Routes | Generated once with the FOSSGIS OSRM bicycle router and shipped in the app (`src/data/routes/`) |
| Account + storage | Google sign-in (`@capgo/capacitor-social-login`) and the Google Sheets + Drive APIs, `drive.file` scope only |
| Extras | Open-Meteo weather, Wikipedia landmarks, local notifications, Android share sheet |
| Screen | `@capacitor-community/keep-awake` |
| Font | Inter (bundled, SIL OFL) |

## Develop
```bash
npm install
npm run dev        # browser preview (rides need a Web Bluetooth bike)
npm test           # journey, ride, route, navigation, sheets and feature tests
npm run android:sync   # build web app and copy into android/
```
Then open `android/` in Android Studio, or run `android\gradlew.bat assembleDebug`.

## Releases and updates
Each GitHub release carries a signed APK. The app checks the latest release (every few hours, or Profile → Check for updates) and downloads and installs newer versions itself; Android confirms the install. To release: bump `version` in `package.json`, add a section to `CHANGELOG.md`, then push a tag `vX.Y.Z`. The **Release** workflow builds, signs and publishes it. One-time setup (signing secrets, Google client for the release key): `docs/RELEASING.md`.

## Route catalogue
`npm run routes` regenerates the pools (≈1 request per second to the public FOSSGIS router; only needed when changing cities or stage distances). See `docs/ROUTES.md`.

## Data
Signed in with Google, the journey lives in a spreadsheet in the rider's own Drive (tabs **Rides**, **RideData**, **Journey**, **Profile**); the phone keeps an offline copy and syncs when online. Reinstalling and signing in restores everything. Without signing in, data stays on the phone. Profile → Export ride history saves a JSON copy.

Google setup (free, one-time): `docs/GOOGLE_SETUP.md`.

## Licence
App source: MIT. Map data © OpenStreetMap contributors (ODbL). See `THIRD_PARTY_NOTICES.md`.
