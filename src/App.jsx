import { useEffect, useRef, useState } from "react";

const TAB_ORDER = ["today", "journey", "stats", "profile"];
import { GlassProvider } from "./glass/Glass.jsx";
import { useBike } from "./bike/useBike.js";
import { useDemoBike, demoTimeScale } from "./bike/demoBike.js";
import { useRide } from "./ride/useRide.js";
import { loadJourney, saveJourney } from "./journey/storage.js";
import { assign, drawRoute, pickRoute, pickedRoute, recordRide, todayStatus, localDate, newJourney, streak } from "./journey/journey.js";
import { loadStage, getRoute } from "./journey/routes.js";
import { stageForDay } from "./journey/stages.js";
import { cachedLandmarks, fetchLandmarks } from "./journey/landmarks.js";
import { isNewStamp } from "./journey/passport.js";
import { checkpoint } from "./journey/checkpoints.js";
import { scheduleReminders, reminderPermission } from "./lib/reminders.js";
import { dist } from "./lib/format.js";
import TabBar from "./ui/TabBar.jsx";
import Today from "./screens/Today.jsx";
import Ride from "./screens/Ride.jsx";
import Complete from "./screens/Complete.jsx";
import Journey from "./screens/Journey.jsx";
import Stats from "./screens/Stats.jsx";
import Profile from "./screens/Profile.jsx";
import ConnectSheet from "./ui/ConnectSheet.jsx";
import RouteSheet from "./ui/RouteSheet.jsx";
import Intro from "./ui/Intro.jsx";
import Welcome from "./screens/Welcome.jsx";
import History from "./screens/History.jsx";
import RideDetail from "./screens/RideDetail.jsx";
import { signIn, signOut } from "./account/google.js";
import { sync, syncState, recordError, resetSync, archiveJourney } from "./account/sync.js";
import { saveSamples } from "./account/samples.js";
import { packSamples } from "./account/records.js";
import UpdateSheet from "./ui/UpdateSheet.jsx";
import { checkForUpdate } from "./lib/updates.js";
import { prefetchRoute } from "./map/nativeMap.js";

export default function App() {
  const realBike = useBike();
  // Demo Mode lasts until the app closes, so a rider never comes back to a simulated bike by accident.
  const [demo, setDemo] = useState({ on: false, pace: "express", rideView: "street", sky: "rain", sound: false });
  const updateDemo = (change) => setDemo((d) => ({ ...d, ...change }));
  const [journey, setJourney] = useState(loadJourney);
  const [intro, setIntro] = useState("playing"); // playing | revealing | done
  const [tab, setTab] = useState("today");
  // Tab transition: the old screen slides out while the new one slides in.
  const [leaving, setLeaving] = useState(null); // { tab, dir }
  const [enterDir, setEnterDir] = useState("up");
  const leaveTimer = useRef(null);
  function changeTab(next) {
    if (next === tab) return;
    const dir = TAB_ORDER.indexOf(next) > TAB_ORDER.indexOf(tab) ? "fwd" : "back";
    clearTimeout(leaveTimer.current);
    setLeaving({ tab, dir });
    setEnterDir(dir);
    setTab(next);
    leaveTimer.current = setTimeout(() => setLeaving(null), 420);
  }
  const [view, setView] = useState("tabs");
  const [route, setRoute] = useState(null);
  const [routeError, setRouteError] = useState("");
  const demoBike = useDemoBike(demo.on, demoTimeScale(route?.length, demo.pace));
  const bike = demo.on ? demoBike : realBike;
  const [sheet, setSheet] = useState(null);
  const [last, setLast] = useState(null);
  const [today, setToday] = useState(localDate());
  const [toast, setToast] = useState("");
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(t);
  }, [toast]);
  const status = todayStatus(journey, today);

  // ---- Google account + Sheets sync ----
  const [syncInfo, setSyncInfo] = useState(() => ({ ...syncState(), running: false }));
  const journeyRef = useRef(journey);
  journeyRef.current = journey;
  async function runSync() {
    const j = journeyRef.current;
    if (!j.account) return;
    setSyncInfo((s) => ({ ...s, running: true }));
    try {
      const res = await sync(j);
      if (res.journey !== j) {
        // First link on this phone: rides and progress from the sheet were merged in.
        setJourney((cur) => ({ ...res.journey, settings: { ...res.journey.settings }, account: cur.account }));
        if (res.restored > 0) setToast(`Restored ${res.restored} ${res.restored === 1 ? "ride" : "rides"} from your Google Sheet.`);
      }
    } catch (e) {
      recordError(e);
    }
    setSyncInfo({ ...syncState(), running: false });
  }
  // Sync a few seconds after anything changes, when the app comes back, and when the phone is online again.
  useEffect(() => {
    if (!journey.account) return;
    const t = setTimeout(runSync, 2500);
    return () => clearTimeout(t);
  }, [journey]);
  useEffect(() => {
    const again = () => { if (!document.hidden) runSync(); };
    window.addEventListener("online", again);
    document.addEventListener("visibilitychange", again);
    return () => { window.removeEventListener("online", again); document.removeEventListener("visibilitychange", again); };
  }, []);
  async function doSignIn() {
    const account = await signIn();
    resetSync();
    setJourney((j) => ({ ...j, account, signInSkipped: false }));
    setSyncInfo({ ...syncState(), running: true });
  }
  async function doSignOut() {
    await signOut();
    resetSync();
    setSyncInfo({ ...syncState(), running: false });
    setJourney((j) => ({ ...j, account: null, signInSkipped: true }));
  }
  const showWelcome = intro !== "playing" && !journey.account && !journey.signInSkipped && view === "tabs";

  // First launch: ask for notification permission once (after the welcome screen), and turn the
  // reminders on if the rider allows it.
  useEffect(() => {
    if (intro !== "done" || showWelcome || journey.notificationsAsked) return;
    const t = setTimeout(async () => {
      const p = await reminderPermission().catch(() => "denied");
      setJourney((j) => ({ ...j, notificationsAsked: true, settings: { ...j.settings, reminder: p === "granted" ? true : j.settings.reminder } }));
    }, 900);
    return () => clearTimeout(t);
  }, [intro, showWelcome, journey.notificationsAsked]);
  const [detail, setDetail] = useState(null); // ride shown in RideDetail

  // App updates: look for a newer GitHub release shortly after start (at most every 6 hours).
  const [update, setUpdate] = useState(null);
  useEffect(() => {
    if (intro !== "done") return;
    const t = setTimeout(() => checkForUpdate().then((u) => u && setUpdate(u)).catch(() => {}), 1500);
    return () => clearTimeout(t);
  }, [intro]);
  async function manualUpdateCheck() {
    try {
      const u = await checkForUpdate({ force: true });
      if (u) setUpdate(u);
      else setToast("You have the latest version of Wanderlap.");
    } catch {
      setToast("Couldn’t reach GitHub. Check your connection and try again.");
    }
  }
  const [detailFrom, setDetailFrom] = useState("tabs");

  // Roll over at midnight / when the app comes back.
  useEffect(() => {
    const check = () => setToday(localDate());
    const t = setInterval(check, 60000);
    document.addEventListener("visibilitychange", check);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", check); };
  }, []);

  useEffect(() => {
    try { saveJourney(journey); } catch {}
  }, [journey]);

  // Make sure today's journey day has a route, then load it. When today is already ridden there
  // is no day to ride, so Demo Mode draws a route of its own (kept only while the app is open).
  const demoDraw = useRef(null);
  const picked = pickedRoute(journey, today);
  useEffect(() => {
    if (view === "ride" || (status.kind !== "ride" && !demo.on)) return;
    let cancelled = false;
    (async () => {
      try {
        let j = journey;
        if (status.kind !== "ride") {
          const pool = await loadStage(stageForDay(j.day));
          if (cancelled) return;
          demoDraw.current ||= drawRoute(pool, j.ridden).id;
          const r = await getRoute(picked || demoDraw.current);
          if (!cancelled) { setRoute(r); setRouteError(""); }
          return;
        }
        if (!j.assignment || j.assignment.day !== j.day) {
          const pool = await loadStage(stageForDay(j.day));
          j = assign(j, pool, today, () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32);
          if (cancelled) return;
          setJourney(j);
        }
        const r = await getRoute(picked || j.assignment.routeId);
        if (!cancelled) { setRoute(r); setRouteError(""); }
      } catch (e) {
        if (!cancelled) setRouteError(e.message);
      }
    })();
    return () => { cancelled = true; };
  }, [journey.day, journey.assignment?.routeId, picked, status.kind, today, demo.on, view === "ride"]);

  // Landmarks for today's route: cached instantly when known, otherwise fetched in the background.
  const [landmarks, setLandmarks] = useState([]);
  useEffect(() => {
    if (!route) return;
    let alive = true;
    setLandmarks(cachedLandmarks(route.id) || []);
    fetchLandmarks(route).then((l) => alive && setLandmarks(l)).catch(() => {});
    // Download the map around today's route so the ride doesn't depend on the network.
    prefetchRoute(route).catch(() => {});
    return () => { alive = false; };
  }, [route?.id]);

  // Reminders (morning + streak-ending): re-plan whenever the day, route or setting changes, and on every open.
  const settingsRef = journey.settings;
  const currentStreak = streak(journey, today);
  useEffect(() => {
    scheduleReminders({
      on: !!settingsRef.reminder,
      day: journey.day,
      streak: currentStreak,
      doneToday: status.kind !== "ride",
      routeName: route?.name,
      city: route?.city,
      km: route ? `${dist(route.length, settingsRef.units, 1).value} ${settingsRef.units}` : "",
    });
  }, [settingsRef.reminder, settingsRef.units, journey.day, status.kind, route?.id, currentStreak, today]);

  const ride = useRide({
    bike,
    route,
    settings: journey.settings,
    onFinish(record) {
      const on = localDate();
      const passed = landmarks.filter((l) => l.at <= record.meters).map((l) => ({ name: l.name, kind: l.kind }));
      if (record.demo) {
        setLast({ ...record, on, landmarks: passed });
        setView("complete");
        return;
      }
      const { samples, ...rest } = record;
      const full = { ...rest, on, day: journey.day, landmarks: passed };
      saveSamples(full.id, packSamples(samples));
      const next = recordRide(journey, full, on);
      setJourney(next);
      const counted = full.completed;
      setLast({ ...full, newStamp: isNewStamp(next, full), check: counted ? checkpoint(full.day) : null });
      setView("complete");
    },
    onCancel() {
      setEnterDir("up");
      setView("tabs");
    },
  });

  function startRide() {
    if (!route) return;
    if (ride.start()) setView("ride");
    else if (bike.status === "connected") setToast("Pedal a few strokes so your bike starts sending data, then tap Start.");
    else setSheet("connect");
  }
  const settings = journey.settings;
  const setSetting = (key, value) => setJourney((j) => ({ ...j, settings: { ...j.settings, [key]: value } }));

  // How a ride looks and sounds. A demo has its own choices and leaves the rider's settings alone.
  const look = demo.on ? demo : settings;
  const setLook = (key, value) => (demo.on ? updateDemo({ [key]: value }) : setSetting(key, value));

  let screen;
  if (view === "ride" && route) screen = <Ride route={route} landmarks={landmarks} ride={ride} bike={bike} settings={settings} look={look} setLook={setLook} day={journey.day} onConnect={() => setSheet("connect")} />;
  else if (showWelcome) screen = <Welcome onSignIn={doSignIn} onSkip={() => setJourney((j) => ({ ...j, signInSkipped: true }))} />;
  else if (view === "history") screen = (
    <main className="screen enter-fwd" key="history" data-glass-fade="100" data-glass-alpha="">
      <History journey={journey} onBack={() => { setEnterDir("back"); setView("tabs"); }} onOpen={(r) => { setDetail(r); setDetailFrom("history"); setView("detail"); }} />
    </main>
  );
  else if (view === "detail" && detail) screen = (
    <main className="screen enter-fwd" key={`detail-${detail.id}`} data-glass-fade="100" data-glass-alpha="">
      <RideDetail ride={detail} units={settings.units} onBack={() => { setEnterDir("back"); setView(detailFrom); }} />
    </main>
  );
  else if (view === "complete" && last) screen = <Complete onMessage={setToast} record={last} journey={journey} today={today} onDone={() => { setLeaving(null); setEnterDir("up"); setView("tabs"); setTab("today"); }} />;
  else {
    const tabs = {
      today: <Today journey={journey} status={status} route={route} routeError={routeError} bike={bike} today={today} landmarks={landmarks} demo={demo} setDemo={updateDemo} picked={picked} onRoute={() => setSheet("route")} onRandomRoute={() => setJourney((j) => pickRoute(j, null, today))} onStart={startRide} onBike={() => setSheet("connect")} onProfile={() => changeTab("profile")} />,
      journey: <Journey journey={journey} today={today} />,
      stats: <Stats journey={journey} today={today} onHistory={() => setView("history")} onOpen={(r) => { setDetail(r); setDetailFrom("tabs"); setView("detail"); }} />,
      profile: <Profile journey={journey} bike={realBike} settings={settings} setSetting={setSetting} onBike={() => setSheet("connect")}
        onCheckUpdates={manualUpdateCheck}
        sync={syncInfo} onSignIn={doSignIn} onSignOut={doSignOut} onSyncNow={runSync}
        onRestart={async () => {
          if (journey.account) await archiveJourney(journey.startedOn);
          setJourney((j) => ({ ...newJourney(localDate()), settings, account: j.account, signInSkipped: j.signInSkipped }));
          setRoute(null); changeTab("today");
        }} />,
    };
    screen = intro === "playing" ? null : (
      <>
        {leaving && leaving.tab !== tab && (
          <main className={`screen leave-${leaving.dir}`} key={leaving.tab} aria-hidden="true" inert="" data-glass-fade="100" data-glass-alpha="">{tabs[leaving.tab]}</main>
        )}
        <main className={`screen enter-${enterDir}`} key={tab} data-glass-fade="100" data-glass-alpha="">{tabs[tab]}</main>
        <TabBar tab={tab} onChange={changeTab} />
      </>
    );
  }

  return (
    <GlassProvider paused={view === "ride"}>
      <div className={`app view-${view}`}>{screen}</div>
      {toast && <p className="toast" role="status">{toast}</p>}
      {intro !== "done" && <Intro onReveal={() => setIntro("revealing")} onDone={() => setIntro("done")} />}
      {update && view !== "ride" && !showWelcome && <UpdateSheet info={update} onClose={() => setUpdate(null)} />}
      {sheet === "route" && (
        <RouteSheet stage={stageForDay(journey.day)} ridden={journey.ridden} current={route?.id} units={settings.units}
          onClose={() => setSheet(null)}
          onPick={(id) => { setSheet(null); setJourney((j) => pickRoute(j, id, today)); }} />
      )}
      {sheet === "connect" && (
        <ConnectSheet bike={realBike}
          onClose={() => { setSheet(null); realBike.stopScan(); }}
          onDemo={view !== "ride" && !demo.on ? () => { setSheet(null); realBike.stopScan(); updateDemo({ on: true }); } : null}
          onConnected={() => { setSheet(null); updateDemo({ on: false }); }} />
      )}
    </GlassProvider>
  );
}
