import { ArrowLeft, ChevronRight } from "lucide-react";
import { Glass } from "../glass/Glass.jsx";
import { dist, clock } from "../lib/format.js";

// Every ride, newest first, grouped by month.
export default function History({ journey, onBack, onOpen }) {
  const units = journey.settings.units;
  const groups = [];
  for (const r of journey.rides) {
    const key = new Date(r.date).toLocaleDateString(undefined, { month: "long", year: "numeric" });
    if (groups.at(-1)?.key !== key) groups.push({ key, rides: [] });
    groups.at(-1).rides.push(r);
  }
  return (
    <div className="history">
      <header className="detail-head">
        <button className="round-glass" onClick={onBack} aria-label="Back"><ArrowLeft size={20} /></button>
        <div>
          <p className="eyebrow-date">{journey.rides.length} {journey.rides.length === 1 ? "ride" : "rides"}</p>
          <h1>All rides</h1>
        </div>
      </header>
      {groups.length === 0 && <p className="muted pad">Your rides will appear here.</p>}
      {groups.map((g) => (
        <section key={g.key}>
          <p className="section-label">{g.key.toUpperCase()}</p>
          <Glass className="card list-card" tint={0.32}>
            <ul>
              {g.rides.map((r) => (
                <li key={r.id}>
                  <button className="ride-row" onClick={() => onOpen(r)}>
                    <span className="ride-day">{r.day ? `D${r.day}` : "–"}</span>
                    <div>
                      <span className="title">{r.name}{r.completed ? "" : " · partial"}</span>
                      <span className="muted small">{r.city}, {r.country} · {new Date(r.date).toLocaleDateString(undefined, { day: "numeric", month: "short" })} · {clock(r.seconds)}</span>
                    </div>
                    <b>{dist(r.meters, units).value} {units}</b>
                    <ChevronRight size={16} aria-hidden="true" className="faint" />
                  </button>
                </li>
              ))}
            </ul>
          </Glass>
        </section>
      ))}
    </div>
  );
}
