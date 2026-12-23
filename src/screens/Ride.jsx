import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, Square, Maximize2, LocateFixed, Landmark, Volume2, VolumeX, Map as MapIcon, Building2, Clapperboard } from "lucide-react";
import CityWeather from "../ui/CityWeather.jsx";
import { Glass } from "../glass/Glass.jsx";
import RideMap from "../map/RideMap.jsx";
import NativeRideMapView from "../map/NativeRideMapView.jsx";
import { nativeMapAvailable } from "../map/nativeMap.js";
import TurnIcon from "../ui/TurnIcon.jsx";
import Sheet from "../ui/Sheet.jsx";
import StoryHUD from "../components/StoryHUD.jsx";
import { storyBeats } from "../story/storyBeats.js";
import { navigationAt, instruction } from "../ride/navigation.js";
import { useCityWeather } from "../journey/weather.js";
import { resolveSky, useLightning } from "../journey/sky.js";
import { useAmbience } from "../audio/ambience.js";
import { clock, dist, short, speed as fmtSpeed } from "../lib/format.js";

// Three.js is only downloaded when the street view is used.
const StreetView = lazy(() => import("../scene/StreetView.jsx"));
const PADDING = { top: 230, bottom: 330, left: 0, right: 0 };
const FILM_PADDING = { top: 110, bottom: 300, left: 0, right: 0 };

export default function Ride({ route, landmarks = [], ride, bike, settings, look, setLook, day, onConnect }) {
  const [following, setFollowing] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const [nativeFailed, setNativeFailed] = useState(false); // native map couldn't start: use the web map
  const [streetFailed, setStreetFailed] = useState(false); // no WebGL: keep the map
  const street = look.rideView === "street" && !streetFailed;
  const units = settings.units;
  const meters = ride.ride.meters;
  const nav = navigationAt(route, meters);
  const after = route.maneuvers.find((m) => m.at > nav.upcoming.at + 0.5);
  const live = ride.fresh ? bike.data.speed || 0 : 0;
  const spd = fmtSpeed(live, units);
  const eta = live > 0.5 ? Math.ceil(nav.remaining / (live / 3.6) / (bike.timeScale || 1) / 60) : null;
  const pct = Math.min(100, (meters / route.length) * 100);
  const cadence = ride.fresh && bike.data.cadence !== undefined ? Math.round(bike.data.cadence) : null;
  const power = ride.fresh && bike.data.power !== undefined ? Math.max(0, bike.data.power) : null;
  const riding = ride.phase === "riding";
  const playPause = riding ? ride.pause : () => !ride.resume() && onConnect();
  const askToEnd = () => { ride.pause(); setConfirm(true); };
  // A landmark card shows from 150 m before a sight until 40 m after it.
  const near = landmarks.find((l) => meters >= l.at - 150 && meters <= l.at + 40) || null;
  const counting = ride.phase === "countdown";
  const sky = resolveSky(look.sky, useCityWeather(route.points[0]));
  // Cinema Story replaces every panel once the countdown is over.
  const [cinema, setCinema] = useState(false);
  const film = cinema && !counting;
  const padding = film ? FILM_PADDING : PADDING;
  const beats = useMemo(() => storyBeats(route, landmarks, units), [route, landmarks, units]);
  useEffect(() => {
    if (!film) return;
    // An open sheet takes Escape for itself.
    const key = (e) => { if (e.key === "Escape" && !document.querySelector('[role="dialog"]')) setCinema(false); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [film]);
  const strikes = useLightning(sky === "storm");
  useAmbience({ on: look.sound, sky, speed: riding ? live : 0, strikes });
  // Show "GO" briefly when the countdown hands over to the ride.
  const [go, setGo] = useState(false);
  const wasCounting = useRef(false);
  useEffect(() => {
    if (wasCounting.current && riding) {
      setGo(true);
      const t = setTimeout(() => setGo(false), 900);
      wasCounting.current = false;
      return () => clearTimeout(t);
    }
    if (counting) wasCounting.current = true;
  }, [ride.phase]);

  return (
    <div className={`ride ${counting || go ? "counting" : ""} ${film ? "film" : ""}`}>
      {street ? (
        <Suspense fallback={<div className="ride-map" />}>
          <StreetView route={route} meters={meters} speed={riding ? live : 0} cadence={riding ? cadence ?? 0 : 0} sky={sky} strikes={strikes}
            landmarks={landmarks} padding={padding} cinema={film} onFail={() => setStreetFailed(true)} />
        </Suspense>
      ) : nativeMapAvailable() && !nativeFailed ? (
        <NativeRideMapView route={route} meters={meters} following={following} buildings={settings.buildings}
          padding={padding} landmarks={landmarks} nearAt={near?.at ?? null}
          hidePuck={counting || go} onFail={() => setNativeFailed(true)} />
      ) : (
        <RideMap route={route} meters={meters} following={following} onFollowChange={setFollowing} buildings={settings.buildings} glassEffect={!!settings.rideGlass}
        padding={padding} landmarks={landmarks} nearAt={near?.at ?? null} />
      )}

      {(counting || go) && (
        <div className="countdown" data-glass-alpha="" role="timer" aria-live="assertive" aria-label={counting ? `Starting in ${ride.count}` : "Go"}>
          <Glass className="countdown-ring" tint={0.28} refraction={22} radius={999} z={11}>
            <svg className="countdown-progress" viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="46" />
              {counting && <circle key={ride.count} className="sweep" cx="50" cy="50" r="46" />}
            </svg>
            <b key={counting ? ride.count : "go"} className={counting ? "num" : "num go"}>{counting ? ride.count : "GO"}</b>
          </Glass>
          {counting && <p className="countdown-hint">Get pedalling</p>}
        </div>
      )}

      {film ? (
        <StoryHUD beats={beats} meters={meters} units={units} riding={riding} tag={ride.phase === "paused" ? "PAUSED" : bike.demo ? "DEMO" : ""}
          stats={[["Speed", Math.round(Number(spd.value)), spd.unit], ["Ridden", dist(meters, units).value, units], ["Time", clock(ride.ride.seconds), ""], ["Cadence", cadence ?? "–", "rpm"], ["Power", power ?? "–", "W"]]}
          notice={ride.notice} onReconnect={bike.status !== "connected" ? onConnect : null}
          sound={look.sound} onSound={() => setLook("sound", !look.sound)} onPause={playPause} onEnd={askToEnd} onExit={() => setCinema(false)} />
      ) : (
        <>
          {near && !counting && (
            <Glass className="landmark-card" key={near.at} z={10} tint={0.4} refraction={14} aria-live="polite">
              <div className="lm-icon"><Landmark size={20} aria-hidden="true" /></div>
              <div className="lm-copy">
                <span className="lm-kind">{near.kind}{meters < near.at ? ` · ${short(near.at - meters, units)} ahead` : " · you’re here"}</span>
                <b>{near.name}</b>
                {near.desc && <span className="lm-desc">{near.desc}</span>}
              </div>
            </Glass>
          )}

          <Glass className="turn-banner" z={10} tint={0.38} refraction={16} aria-live="polite">
            <div className="turn-icon"><TurnIcon step={nav.upcoming} size={30} /></div>
            <div className="turn-copy">
              <b>{nav.upcoming.type === "arrive" ? short(nav.remaining, units) : short(nav.turnDistance, units)}</b>
              <span>{nav.upcoming.type === "arrive" ? "to the finish" : `${nav.instruction}${nav.nextStreet ? ` onto ${nav.nextStreet}` : ""}`}</span>
            </div>
            <span className="ride-tag">{counting ? "READY" : ride.phase === "paused" ? "PAUSED" : bike.demo ? "DEMO" : "LIVE"}</span>
          </Glass>
          {after && nav.upcoming.type !== "arrive" && (
            <p className="then-chip">Then {instruction(after).toLowerCase()} in {short(after.at - nav.upcoming.at, units)}</p>
          )}

          <div className="map-buttons">
            <button className="round-glass" aria-label="Film: Cinema Story" title="Cinema Story" onClick={() => { setFollowing(true); setCinema(true); }}><Clapperboard size={19} /></button>
            {!streetFailed && (
              <button className="round-glass" aria-label={street ? "Show map" : "Show 3D street"} onClick={() => setLook("rideView", street ? "map" : "street")}>
                {street ? <MapIcon size={19} /> : <Building2 size={19} />}
              </button>
            )}
            {!street && <button className="round-glass" aria-label={following ? "Show whole route" : "Follow rider"} onClick={() => setFollowing(!following)}>
              {following ? <Maximize2 size={19} /> : <LocateFixed size={19} />}
            </button>}
            <button className="round-glass" aria-label="Weather sound" aria-pressed={look.sound} onClick={() => setLook("sound", !look.sound)}>
              {look.sound ? <Volume2 size={19} /> : <VolumeX size={19} />}
            </button>
          </div>
          <p className="road-chip">{nav.street}</p>

          <Glass as="section" className="hud" z={10} tint={0.42} refraction={18} aria-label="Ride stats">
            {ride.notice && <p className="hud-notice" role="status">{ride.notice}{bike.status !== "connected" && <button className="link" onClick={onConnect}>Reconnect</button>}</p>}
            <div className="hud-top">
              <div className="speed"><b>{Math.round(Number(spd.value))}</b><span>{spd.unit}</span></div>
              <div className="hud-grid">
                <div><b>{dist(meters, units).value}<small> {units}</small></b><span>Ridden</span></div>
                <div><b>{clock(ride.ride.seconds)}</b><span>Time</span></div>
                <div><b>{cadence ?? "–"}<small> rpm</small></b><span>Cadence</span></div>
                <div><b>{power ?? "–"}<small> W</small></b><span>Power</span></div>
              </div>
            </div>
            <div className="hud-progress">
              <div className="bar" role="progressbar" aria-label="Route progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}><span style={{ width: `${pct}%` }} /></div>
              <div className="row small muted"><span><b className="bright">{dist(nav.remaining, units).value} {units}</b> to finish</span><span className="hud-right"><CityWeather point={route.points[0]} units={units} compact className="hud-weather" />{eta ? `~${eta} min` : bike.demo ? "Demo" : `Day ${day}`}</span></div>
            </div>
            {counting ? (
            <div className="hud-actions">
              <button className="secondary wide" onClick={ride.cancel}>Cancel</button>
            </div>
            ) : (
            <div className="hud-actions">
              <button className="primary" onClick={playPause}>
                {riding ? <Pause size={17} fill="currentColor" aria-hidden="true" /> : <Play size={17} fill="currentColor" aria-hidden="true" />}
                {riding ? "Pause" : "Resume"}
              </button>
              <button className="square-button" aria-label="End ride" onClick={askToEnd}>
                <Square size={16} fill="currentColor" />
              </button>
            </div>
            )}
          </Glass>
        </>
      )}

      {confirm && bike.demo && (
        <Sheet title="End this demo?" onClose={() => setConfirm(false)}>
          <p className="muted">Skip to the finish to see the Ride Invoice, sticker and GPX export for the whole route. Demo rides are never saved to your journey.</p>
          <div className="sheet-actions">
            <button className="primary" onClick={() => { setConfirm(false); ride.skipToFinish(); }}>Skip to the finish</button>
            <button className="secondary" onClick={() => { setConfirm(false); ride.resume(); }}>Keep riding</button>
            <button className="secondary danger" onClick={() => { setConfirm(false); ride.cancel(); }}>Leave demo ride</button>
          </div>
        </Sheet>
      )}
      {confirm && !bike.demo && (
        <Sheet title="End this ride?" onClose={() => setConfirm(false)}>
          <p className="muted">You’ve ridden {dist(meters, units).value} of {dist(route.length, units).value} {units}. The ride is saved, but Day {day} only counts once you finish the whole route — you can start it again any time.</p>
          <div className="sheet-actions">
            <button className="primary" onClick={() => { setConfirm(false); ride.resume(); }}>Keep riding</button>
            <button className="secondary danger" onClick={() => { setConfirm(false); ride.finish(false); }}>End ride</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
