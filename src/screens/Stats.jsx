import { ChevronRight } from "lucide-react";
import { Glass } from "../glass/Glass.jsx";
import { totals, longestStreak, week } from "../journey/journey.js";
import { dist, hours, speed } from "../lib/format.js";

const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
function when(iso) {
  const d = new Date(iso), now = new Date();
  const diff = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 86400000);
  if (diff === 0) return "today";
  if (diff === 1) return "yesterday";
  if (diff < 7) return d.toLocaleDateString(undefined, { weekday: "short" });
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export default function Stats({ journey, today, onHistory, onOpen }) {
  const units = journey.settings.units;
  const t = totals(journey);
  const w = week(journey, today);
  const max = Math.max(1, ...w.map((d) => d.meters));
  const weekTotal = w.reduce((s, d) => s + d.meters, 0);
  const top = speed(t.topSpeed, units);
  const rides = journey.rides;
  return (
    <div className="stats">
      <header className="page-head">
        <p className="eyebrow-date">{journey.account ? "Saved to your Google Sheet" : "All rides on this phone"}</p>
        <h1>Stats</h1>
      </header>
      <div className="tiles">
        <Glass className="tile" tint={0.32}><b>{dist(t.meters, units, 1).value}<small> {units}</small></b><span>Total distance</span></Glass>
        <Glass className="tile" tint={0.32}><b>{hours(t.seconds)}</b><span>Time in the saddle</span></Glass>
        <Glass className="tile" tint={0.32}><b>{longestStreak(journey)} {longestStreak(journey) === 1 ? "day" : "days"}</b><span>Longest streak</span></Glass>
        <Glass className="tile" tint={0.32}><b>{top.value}<small> {top.unit}</small></b><span>Top speed</span></Glass>
      </div>
      <Glass as="section" className="card" aria-label="This week">
        <div className="row baseline"><b>This week</b><span className="muted small">{dist(weekTotal, units, 1).value} {units}</span></div>
        <div className="week">
          {w.map((d, i) => (
            <div key={d.key} className="week-col">
              <div className="week-bar-box"><span className={`week-bar ${d.meters ? "" : "zero"} ${d.today ? "today" : ""}`} style={{ height: `${d.meters ? Math.max(10, (d.meters / max) * 100) : 6}%` }} title={`${dist(d.meters, units, 1).value} ${units}`} /></div>
              <span className={d.today ? "bright" : ""}>{DAY_LETTERS[i]}</span>
            </div>
          ))}
        </div>
      </Glass>
      <Glass as="section" className="card list-card" aria-label="Recent rides">
        <div className="row baseline list-title-row">
          <b className="list-title">Recent rides</b>
          {rides.length > 0 && <button className="link quiet" onClick={onHistory}>See all {rides.length}</button>}
        </div>
        {rides.length === 0 && <p className="muted small pad">Your rides will appear here.</p>}
        <ul>
          {rides.slice(0, 5).map((r) => (
            <li key={r.id}>
              <button className="ride-row" onClick={() => onOpen(r)}>
                <div>
                  <span className="title">{r.completed ? `${r.name}` : `${r.name} · partial`}</span>
                  <span className="muted small">{r.city} · {when(r.date)}</span>
                </div>
                <b>{dist(r.meters, units).value} {units}</b>
                <ChevronRight size={16} aria-hidden="true" className="faint" />
              </button>
            </li>
          ))}
        </ul>
      </Glass>
    </div>
  );
}
