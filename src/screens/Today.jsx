import { Play, Flame, Lock, PartyPopper, Check, Route as RouteIcon, Timer, CornerUpRight, Landmark } from "lucide-react";
import { Glass } from "../glass/Glass.jsx";
import MiniMap from "../map/MiniMap.jsx";
import Avatar from "../ui/Avatar.jsx";
import CityWeather from "../ui/CityWeather.jsx";
import Segmented from "../ui/Segmented.jsx";
import RideSetup from "../ui/RideSetup.jsx";
import { DAYS, stageForDay, stageDays, stageName, stageTarget } from "../journey/stages.js";
import { streak, totals, week } from "../journey/journey.js";
import { dist } from "../lib/format.js";

const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function BikePill({ bike, onBike }) {
  const on = bike.status === "connected";
  return (
    <button className={`bike-pill ${on ? "on" : ""}`} onClick={onBike} aria-label={bike.demo ? "Demo bike in use. Connect a real bike" : on ? `Bike connected: ${bike.name}` : "Connect bike"}>
      <span className="dot" aria-hidden="true" />
      {bike.demo ? "Demo bike" : on ? "Bike ready" : "Connect"}
    </button>
  );
}

// Journey progress ring: share of the 365 days completed.
function Ring({ done }) {
  const pct = Math.min(1, done / DAYS);
  const C = 2 * Math.PI * 34;
  return (
    <svg viewBox="0 0 80 80" className="ring" aria-hidden="true">
      <circle cx="40" cy="40" r="34" className="ring-track" />
      <circle cx="40" cy="40" r="34" className="ring-fill" strokeDasharray={`${Math.max(0.5, pct * C)} ${C}`} />
    </svg>
  );
}

export default function Today({ journey, status, route, routeError, bike, today, landmarks = [], demo, setDemo, picked, onRoute, onRandomRoute, onStart, onBike, onProfile }) {
  const units = journey.settings.units;
  const t = totals(journey);
  const s = streak(journey, today);
  const w = week(journey, today);
  const day = status.kind === "ride" ? status.day : Math.min(journey.day, DAYS);
  const stage = stageForDay(day);
  const { first, last } = stageDays(stage);
  const km = (m) => (units === "mi" ? (m / 1609.344).toFixed(1) : (m / 1000).toFixed(1));
  const done = journey.day - 1;
  const rideMinutes = route ? Math.max(1, Math.round((route.length / 1000 / 20) * 60 / (bike.timeScale || 1))) : "–";
  const firstName = journey.account?.givenName;

  return (
    <div className="today">
      <header className="home-head">
        <button className="home-who" onClick={onProfile} aria-label="Open profile">
          <Avatar account={journey.account} size={46} />
          <div>
            <p className="eyebrow-date">{greeting()}{firstName ? `, ${firstName}` : ""}</p>
            <h1 className="day-title">
              {status.kind === "finished" ? "365 days" : `Day ${status.kind === "done" ? status.day : day}`} <span>of {DAYS}</span>
            </h1>
          </div>
        </button>
        <BikePill bike={bike} onBike={onBike} />
      </header>

      {status.kind === "finished" && (
        <Glass as="section" className="card done-card">
          <PartyPopper size={28} aria-hidden="true" />
          <h2>You rode all 365 days.</h2>
          <p className="muted">{dist(t.meters, units, 1).value} {units} across {t.countries} countries. Restart from Profile to ride a new year.</p>
        </Glass>
      )}

      {status.kind === "done" && (
        <Glass as="section" className="card done-card">
          <Lock size={24} aria-hidden="true" />
          <h2>Day {status.day} is done.</h2>
          <p className="muted">Day {status.nextDay} unlocks tomorrow. Your next route stays a surprise until then.</p>
        </Glass>
      )}

      {(status.kind === "ride" || demo.on) && (
        <section className="hero" aria-label={status.kind === "ride" ? "Today’s route" : "Demo route"}>
          {route ? (
            <MiniMap points={route.points} tilt className="hero-map" label={`Route map of ${route.name}, ${route.city}`} />
          ) : (
            <div className="hero-map skeleton">{routeError ? <p className="error">{routeError}</p> : null}</div>
          )}
          <div className="hero-fade" aria-hidden="true" />
          <span className="chip floating">{status.kind === "ride" ? "TODAY’S ROUTE" : "DEMO ROUTE"}</span>
          <Segmented label="Route selection" className="route-mode" value={picked ? "pick" : "random"}
            onChange={(v) => (v === "random" ? onRandomRoute() : onRoute())} options={[["random", "Random"], ["pick", "Choose"]]} />
          {route && <CityWeather point={route.points[0]} units={units} className="hero-weather" />}
          <div className="hero-info">
            <p className="place">{route ? `${route.city}, ${route.country}` : "Choosing your route…"}</p>
            <h2>{route?.name || " "}</h2>
            <div className="hero-chips">
              <span><RouteIcon size={14} aria-hidden="true" />{route ? dist(route.length, units, 1).value : "–"} {units}</span>
              <span><Timer size={14} aria-hidden="true" />~{rideMinutes} min</span>
              <span><CornerUpRight size={14} aria-hidden="true" />{route ? route.turns : "–"} turns</span>
              {landmarks.length > 0 && <span><Landmark size={14} aria-hidden="true" />{landmarks.length} {landmarks.length === 1 ? "sight" : "sights"}</span>}
            </div>
            <button className="primary big start" onClick={onStart} disabled={!route}>
              <Play size={18} fill="currentColor" aria-hidden="true" /> {demo.on ? "Start demo ride" : `Start Day ${day}`}
            </button>
          </div>
        </section>
      )}

      <RideSetup demo={demo} setDemo={setDemo} />

      <Glass as="section" className="card week-card" aria-label="This week">
        <div className="row baseline">
          <b>This week</b>
          <span className="streak-tag"><Flame size={15} aria-hidden="true" /> {s}-day streak</span>
        </div>
        <ol className="week-dots">
          {w.map((d, i) => (
            <li key={d.key} className={`${d.meters ? "rode" : ""} ${d.today ? "today" : ""}`}>
              <span className="wd-dot">{d.meters ? <Check size={14} strokeWidth={3} aria-label="Rode" /> : null}</span>
              <span className="wd-letter">{LETTERS[i]}</span>
            </li>
          ))}
        </ol>
      </Glass>

      <div className="pair">
        <Glass className="journey-tile" tint={0.32} aria-label="Journey progress">
          <div className="ring-wrap">
            <Ring done={done} />
            <b>{Math.round((done / DAYS) * 100)}%</b>
          </div>
          <div>
            <b>{done} of {DAYS}</b>
            <span>{t.countries} {t.countries === 1 ? "country" : "countries"} · {dist(t.meters, units, 0).value} {units}</span>
          </div>
        </Glass>
        <Glass className="stage-tile" tint={0.32} aria-label="Stage">
          <span className="stage-k">Stage {stage}</span>
          <b>{stageName(stage)}</b>
          <div className="bar" role="progressbar" aria-label="Stage progress" aria-valuemin={0} aria-valuemax={last - first + 1} aria-valuenow={day - first}>
            <span style={{ width: `${((day - first) / (last - first + 1)) * 100}%` }} />
          </div>
          <span>{km(stageTarget(stage) * 0.9)}–{km(stageTarget(stage) * 1.1)} {units} · day {day - first + 1}/{last - first + 1}</span>
        </Glass>
      </div>
    </div>
  );
}
