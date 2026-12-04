import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Landmark, Loader2 } from "lucide-react";
import { Glass } from "../glass/Glass.jsx";
import MiniMap from "../map/MiniMap.jsx";
import { getRoute } from "../journey/routes.js";
import { unpackSamples } from "../account/records.js";
import { loadRideSamples } from "../account/sync.js";
import { clock, dist } from "../lib/format.js";
import { splits } from "./splits.js";

function Chart({ samples, field, label, unit, color }) {
  const pts = samples.filter((s) => s[field] !== null && s[field] !== undefined);
  if (pts.length < 3) return null;
  const W = 320, H = 96, maxT = samples.at(-1).t || 1;
  const vals = pts.map((s) => s[field]);
  const max = Math.max(...vals) * 1.1 || 1, avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const x = (t) => (t / maxT) * W, y = (v) => H - (v / max) * H;
  const line = pts.map((s, i) => `${i ? "L" : "M"}${x(s.t).toFixed(1)},${y(s[field]).toFixed(1)}`).join("");
  return (
    <figure className="chart">
      <figcaption><span>{label}</span><b>{avg.toFixed(field === "s" ? 1 : 0)} <small>{unit} avg</small></b><span className="muted small">max {Math.max(...vals).toFixed(field === "s" ? 1 : 0)}</span></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${label} over the ride, average ${avg.toFixed(0)} ${unit}`}>
        <defs><linearGradient id={`g-${field}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity="0.35" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
        <path d={`${line}L${x(pts.at(-1).t)},${H}L${x(pts[0].t)},${H}Z`} fill={`url(#g-${field})`} />
        <path d={line} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <line x1="0" x2={W} y1={y(avg)} y2={y(avg)} stroke={color} strokeOpacity="0.45" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
      </svg>
    </figure>
  );
}

export default function RideDetail({ ride, units, onBack }) {
  const [points, setPoints] = useState(null);
  const [packed, setPacked] = useState(null); // null = loading, "" = none
  useEffect(() => { getRoute(ride.routeId).then((r) => setPoints(r.points)).catch(() => {}); }, [ride.routeId]);
  useEffect(() => { loadRideSamples(ride.id).then((p) => setPacked(p || "")).catch(() => setPacked("")); }, [ride.id]);
  const samples = useMemo(() => {
    const s = unpackSamples(packed || "");
    return units === "mi" ? s.map((x) => ({ ...x, s: x.s / 1.609344 })) : s;
  }, [packed, units]);
  const sp = splits(samples, units === "mi" ? 1609.344 : 1000);
  const fastest = sp.filter((x) => x.full).reduce((m, x) => (m && m.seconds <= x.seconds ? m : x), null);
  const avg = ride.seconds > 0 ? (ride.meters / ride.seconds) * 3.6 : 0;
  const date = new Date(ride.date).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return (
    <div className="detail">
      <header className="detail-head">
        <button className="round-glass" onClick={onBack} aria-label="Back"><ArrowLeft size={20} /></button>
        <div>
          <p className="eyebrow-date">{ride.day ? `Day ${ride.day} · ` : ""}{date}</p>
          <h1>{ride.name}</h1>
          <p className="muted">{ride.city}, {ride.country}{ride.completed ? "" : " · didn’t finish"}</p>
        </div>
      </header>

      <Glass as="section" className="card result-card" tint={0.3}>
        {points && <MiniMap points={points} className="result-map" label={`Map of ${ride.name}`} />}
        <div className="six">
          <div><b>{dist(ride.meters, units).value}<small> {units}</small></b><span>Distance</span></div>
          <div><b>{clock(ride.seconds)}</b><span>Ride time</span></div>
          <div><b>{(units === "mi" ? avg / 1.609344 : avg).toFixed(1)}</b><span>Avg {units === "mi" ? "mph" : "km/h"}</span></div>
          <div><b>{ride.avgCadence ?? "–"}</b><span>Avg rpm</span></div>
          <div><b>{ride.avgPower ?? "–"}<small> W</small></b><span>Avg power</span></div>
          <div><b>{ride.energy ?? "–"}</b><span>kcal</span></div>
        </div>
      </Glass>

      <Glass as="section" className="card charts" tint={0.32} aria-label="Ride charts">
        {packed === null && <p className="muted small row"><Loader2 size={16} className="spin" aria-hidden="true" /> Loading ride data…</p>}
        {packed === "" && <p className="muted small">No second-by-second data for this ride.</p>}
        {samples.length > 2 && (
          <>
            <Chart samples={samples} field="s" label="Speed" unit={units === "mi" ? "mph" : "km/h"} color="#7cc4ff" />
            <Chart samples={samples} field="c" label="Cadence" unit="rpm" color="#7ee0b0" />
            <Chart samples={samples} field="p" label="Power" unit="W" color="#ffc861" />
          </>
        )}
      </Glass>

      {sp.length > 0 && (
        <Glass as="section" className="card splits" tint={0.32} aria-label="Splits">
          <b>Splits</b>
          <table>
            <thead><tr><th>{units}</th><th>Time</th><th>Speed</th></tr></thead>
            <tbody>
              {sp.map((x) => {
                const v = (x.meters / x.seconds) * 3.6;
                return (
                  <tr key={x.n} className={x === fastest ? "best" : ""}>
                    <td>{x.full ? x.n : `${x.n} (${(x.meters / (units === "mi" ? 1609.344 : 1000)).toFixed(2)})`}</td>
                    <td>{clock(x.seconds)}</td>
                    <td>{(units === "mi" ? v / 1.609344 : v).toFixed(1)} {units === "mi" ? "mph" : "km/h"}{x === fastest ? " · fastest" : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Glass>
      )}

      {ride.landmarks?.length > 0 && (
        <Glass as="section" className="card sights-card" tint={0.32} aria-label="Sights passed">
          <b>Sights you passed</b>
          <ul>{ride.landmarks.map((l) => (<li key={l.name}><Landmark size={15} aria-hidden="true" /><span>{l.name}</span><small>{l.kind}</small></li>))}</ul>
          <span className="fine">From Wikipedia</span>
        </Glass>
      )}
    </div>
  );
}
