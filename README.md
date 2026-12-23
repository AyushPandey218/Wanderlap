<p align="center">
  <img src="docs/assets/banner.png" alt="Wanderlap — a 365-day journey around the world, ridden on your indoor bike" width="100%">
</p>

<p align="center">
  <a href="https://github.com/AyushPandey218/Wanderlap/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/AyushPandey218/Wanderlap?style=for-the-badge&color=5ab0ff&labelColor=0b1428&label=release"></a>
  <a href="https://github.com/AyushPandey218/Wanderlap/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/AyushPandey218/Wanderlap/total?style=for-the-badge&color=c9a6ff&labelColor=0b1428&label=downloads"></a>
  <img alt="Android" src="https://img.shields.io/badge/Android-7.0%2B-7ee0b0?style=for-the-badge&logo=android&logoColor=white&labelColor=0b1428">
  <a href="https://github.com/AyushPandey218/Wanderlap/actions/workflows/check.yml"><img alt="Checks" src="https://img.shields.io/github/actions/workflow/status/AyushPandey218/Wanderlap/check.yml?branch=main&style=for-the-badge&label=checks&labelColor=0b1428"></a>
  <img alt="Licence" src="https://img.shields.io/badge/licence-MIT-ffc861?style=for-the-badge&labelColor=0b1428">
</p>

<p align="center">
  <b>Every day, a new real road somewhere in the world.</b><br>
  Connect your indoor bike, press Start, and ride it with live 3D navigation.
</p>

<p align="center">
  <a href="https://github.com/AyushPandey218/Wanderlap/releases/latest"><b>⬇ Download the APK</b></a>
  &nbsp;·&nbsp;
  <a href="https://ayushpandey218.github.io/Wanderlap/">Website</a>
  &nbsp;·&nbsp;
  <a href="CHANGELOG.md">What's new</a>
  &nbsp;·&nbsp;
  <a href="https://ayushpandey218.github.io/Wanderlap/privacy.html">Privacy</a>
</p>

<table>
  <tr>
    <td width="58%" valign="middle">
      <a href="https://ayushpandey218.github.io/Wanderlap/#video"><img src="docs/assets/demo.gif" alt="Wanderlap in 21 seconds: riding through Rome with live 3D navigation, finishing the day and stamping the passport" width="100%"></a>
    </td>
    <td width="42%" valign="middle">
      <h2>Your bike stays home.<br>You don't.</h2>
      <p>🌍 A new real road every day<br>🧭 Live 3D navigation<br>🛂 Passport stamps for every country</p>
    </td>
  </tr>
</table>

---

## 🎬 90-Second Demo Day Script

No bike required on stage — show why Wanderlap turns boring indoor cardio into a **pedal-powered midnight road movie**:

1. **00–30s · Zero-Install Web Demo & Rain Ambience**  
   Open the Web app, toggle **Demo Mode** (`src/bike/demoBike.js`) on **today's random route** in **midnight rain**, and turn on the zero-copyright **Web Audio weather soundscape** (`src/audio/ambience.js`) — full-bleed dark 3D streets, zero Bluetooth setup.
2. **30–60s · Cinema Ride HUD & Micro-Story Beats**  
   Tap the **Film** button to enter **Cinema Story HUD** (`src/components/StoryHUD.jsx`). Raw watts and countdowns disappear behind floating chapter dots (`2/4 stories`) and landmark micro-stories (`src/story/storyBeats.js`) along the route — tap *Peek stats* only if you want numbers.
3. **60–90s · Ride Invoice, Sticker & Strava GPX**  
   Finish the ride to flip into the **V4 Ride Invoice** (`PAID · 領収済`, 5 core stats + 3 `km/h` splits), switch to the **1080×1920 transparent PNG sticker** (`renderSticker`) for IG Story / Xiaohongshu photo overlays, and click **Export GPX** (`src/export/gpx.js`) for Strava / Garmin / Keep import.

---

## ✨ Highlights

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🌍 A 365-day journey</h3>
      Your Day 1 starts when you do. Each day brings one random route from <b>416 real rides in 81 cities across 46 countries</b> — finish it to unlock tomorrow.
    </td>
    <td width="50%" valign="top">
      <h3>🧭 Tesla-style 3D navigation</h3>
      A tilted, heading-up night map with 3D buildings, a glowing route, turn-by-turn directions and landmarks as you pass them. Drawn natively on Android and saved for offline use.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <h3>🚴 Your bike, live</h3>
      Connects to FTMS indoor bikes over Bluetooth. Your real speed moves you along the map, with cadence, power and energy in the HUD.
    </td>
    <td valign="top">
      <h3>📊 Every ride, in detail</h3>
      Speed, cadence and power charts, per-km splits, the sights you passed, plus streaks, weekly totals and a world map of where you've been.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <h3>🛂 Passport stamps & share cards</h3>
      Collect a stamp for each new country and share a Ride Invoice with your route, stats and splits.
    </td>
    <td valign="top">
      <h3>☁️ Your data, your Drive</h3>
      Sign in with Google and your journey lives in a spreadsheet in <i>your own</i> Drive. Reinstall, sign in, and everything comes back.
    </td>
  </tr>
</table>

## 📱 Screens

<p align="center">
  <img src="docs/assets/screen-today.png" width="19%" alt="Today: the day's route on a tilted map with local weather">
  <img src="docs/assets/screen-ride.png" width="19%" alt="Ride: 3D navigation, a landmark ahead and live bike stats">
  <img src="docs/assets/screen-complete.png" width="19%" alt="Ride complete: summary and a new passport stamp">
  <img src="docs/assets/screen-passport.png" width="19%" alt="Journey: 365-day grid and passport stamps">
  <img src="docs/assets/screen-detail.png" width="19%" alt="Ride detail: charts and per-km splits">
</p>
<p align="center"><sub>Today · Ride · Ride complete · Journey & passport · Ride detail</sub></p>

## 🗺️ How the journey works

| Rule | How it works |
|---|---|
| **Your own Day 1** | Each rider's journey starts the day they begin and runs to Day 365. |
| **One route a day** | Picked at random from the current stage's pool and kept, so reopening the app never changes it. Ridden routes aren't repeated. Routes can't be picked: the **Random daily** setting on the route card shows the pool the draw comes from. |
| **Unfinished days carry over** | A day only counts when its whole route is ridden. At most one new day unlocks per calendar day. |
| **Getting harder** | 26 stages of two weeks. Difficulty is distance only — about **3 km** in Stage 1 up to about **30 km** in Stage 26. |
| **Reminders** | A morning nudge with today's route, and an evening one when your streak is about to end. Skipped once you've ridden. |

## 📦 Install

1. Download the latest **`Wanderlap-x.y.z.apk`** from [Releases](https://github.com/AyushPandey218/Wanderlap/releases/latest) and open it on your phone (allow installing from your browser if Android asks).
2. Open Wanderlap, sign in with Google (optional), and connect your bike from **Profile** or the **Connect** button.
3. After that, the app updates itself: new releases show up as **Update available** (or **Profile → Check for updates**).

Needs Android 7.0+ and an indoor bike that speaks the standard **FTMS** Bluetooth service. No bike? **Demo Mode** simulates one; demo rides never count towards your journey.

## 🛠️ Built with (all free)

| Part | Tool |
|---|---|
| App | React 18 + Vite, packaged for Android with Capacitor 8 |
| Bike | `@capacitor-community/bluetooth-le` / Web Bluetooth — FTMS Indoor Bike Data |
| Ride map | **MapLibre Native** on Android (native plugin, offline route areas); MapLibre GL JS 6 in the browser — OpenFreeMap tiles, custom night style, 3D buildings |
| Street view | **Three.js** — real buildings and roads from the same OpenFreeMap tiles, with rain, snow and storm (`src/scene/`) |
| Weather sound | Web Audio, synthesised in the app with no recordings (`src/audio/ambience.js`) |
| Glass UI | Custom WebGL2 renderer (`src/glass/`): refraction, blur, chromatic edge, rim light |
| Routes | Pre-generated with the FOSSGIS OSRM bicycle router and shipped in the app (`src/data/routes/`) |
| Account & storage | Google sign-in + Google Sheets and Drive APIs, `drive.file` scope only |
| Extras | Open-Meteo weather, Wikipedia landmarks, local notifications, Android share sheet |
| Updates | GitHub Releases + a small native installer plugin |

## 💾 Your data

### Ride exports and heart rate

From the ride summary, tap the download icon or choose **Share → Export GPX**. Choose a folder in Android's file picker. The GPX 1.1 file follows the virtual route and includes timestamps and available sensor readings. Other apps may calculate a slightly different distance or display fewer metrics.

If your FTMS bike transmits heart rate, Wanderlap records it with your ride samples and shows average BPM on the summary. Review the file and card before sharing them.

### Backup and restore

Signed in, your journey is a spreadsheet in your own Google Drive with four tabs: **Rides** (one readable row per ride), **RideData** (5-second samples), **Journey** and **Profile**. The phone keeps an offline copy and syncs when it's online. Wanderlap can only see that one spreadsheet — nothing else in your Drive. Not signed in, everything stays on the phone; **Profile → Export ride history** saves a JSON copy any time.

## 👩‍💻 Develop

```bash
npm install            # also applies a small fix to the sign-in plugin (scripts/patch-social-login.mjs)
npm run dev            # browser preview (ride with Demo Mode, or a real bike over Web Bluetooth)
npm test               # journey, ride, route, navigation, sheets, updates and feature tests
npm run android:sync   # build the web app and copy it into android/
```

Then open `android/` in Android Studio, or run `android\gradlew.bat assembleDebug`.

<details>
<summary><b>Google sign-in setup</b></summary>

Free, one-time: a Google Cloud project with a Web client and Android clients for the debug and release keys. Step by step in [`docs/GOOGLE_SETUP.md`](docs/GOOGLE_SETUP.md). Put the Web client ID in `.env.local`:

```
VITE_GOOGLE_WEB_CLIENT_ID=1234567890-abc123.apps.googleusercontent.com
```
</details>

<details>
<summary><b>Releasing</b></summary>

1. Bump `"version"` in `package.json`.
2. Add a section for it to [`CHANGELOG.md`](CHANGELOG.md) — it becomes the release notes.
3. Push to `main`. The **Release** workflow tests, builds, signs and publishes the APK, and the app offers it as an update.

One-time setup (signing secrets, release key): [`docs/RELEASING.md`](docs/RELEASING.md).
</details>

<details>
<summary><b>Route catalogue</b></summary>

`npm run routes` regenerates the route pools (about one request per second to the public FOSSGIS router; only needed when changing cities or stage distances). See [`docs/ROUTES.md`](docs/ROUTES.md).
</details>

### Contributors

<!-- contributors:start -->
<p align="left">
  <a href="https://github.com/AyushPandey218"><img src="https://github.com/AyushPandey218.png?size=80" width="36" height="36" align="middle" alt=""> Ayush Pandey</a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="https://github.com/moose-lab"><img src="https://github.com/moose-lab.png?size=80" width="36" height="36" align="middle" alt=""> moose-lab</a>
</p>
<!-- contributors:end -->

## 🙏 Credits

The Bluetooth bike connection and ride tracking come from my earlier project, **PedalSync**.
Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors · tiles by [OpenFreeMap](https://openfreemap.org) · routing by [FOSSGIS](https://fossgis.de) · weather by [Open-Meteo](https://open-meteo.com) · landmarks from [Wikipedia](https://www.wikipedia.org). Full list in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

## 📄 Licence

App source: [MIT](LICENSE). Map data: ODbL.

<p align="center"><sub>Wanderlap · ONE LAP AT A TIME</sub></p>
