import { useEffect, useRef } from "react";
import { Glass } from "../glass/Glass.jsx";
import MiniMap from "../map/MiniMap.jsx";
import { DAYS, STAGES, stageForDay } from "../journey/stages.js";
import { totals } from "../journey/journey.js";
import { dist } from "../lib/format.js";
import { stamps } from "../journey/passport.js";
import Stamp from "../ui/Stamp.jsx";

export default function Journey({ journey }) {
  const units = journey.settings.units;
  const t = totals(journey);
  const done = journey.day - 1;
  const current = stageForDay(Math.min(journey.day, DAYS));
  const stops = t.cities.map((c) => c.at).filter(Boolean);
  const strip = useRef(null);
  useEffect(() => {
    strip.current?.querySelector(".stage.now")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, []);
  const passport = stamps(journey);
  const km = (m) => (units === "mi" ? (m / 1609.344).toFixed(1) : (m / 1000).toFixed(1));
  return (
    <div className="journey">
      <header className="page-head">
        <p className="eyebrow-date">{done} of {DAYS} days ridden</p>
        <h1>Your journey</h1>
      </header>
      <section className="world-card">
        {stops.length ? (
          <MiniMap stops={stops} world className="world-map" label={`World map of ${stops.length} completed routes`} />
        ) : (
          <div className="world-map empty"><p className="muted">Finish your first day to start drawing your path around the world.</p></div>
        )}
        <span className="chip floating bottom">{t.countries} {t.countries === 1 ? "country" : "countries"} · {dist(t.meters, units, 1).value} {units}</span>
      </section>

      <Glass as="section" className="card">
        <div className="row baseline">
          <b>365 days</b>
          <div className="legend"><span><i className="sw ridden" />Ridden</span><span><i className="sw now" />Today</span></div>
        </div>
        <div className="days" role="img" aria-label={`${done} of ${DAYS} days ridden; day ${Math.min(journey.day, DAYS)} is next`}>
          {Array.from({ length: DAYS }, (_, i) => (
            <i key={i} className={i + 1 < journey.day ? "ridden" : i + 1 === journey.day ? "now" : ""} />
          ))}
        </div>
      </Glass>

      <p className="section-label">PASSPORT · {passport.length} {passport.length === 1 ? "STAMP" : "STAMPS"}</p>
      <Glass as="section" className="card passport" tint={0.3} aria-label="Passport stamps">
        {passport.length ? (
          <div className="stamps">{passport.map((st) => <Stamp key={st.country} stamp={st} size={96} />)}</div>
        ) : (
          <p className="muted small passport-empty">Each new country you finish a day in stamps your passport.</p>
        )}
      </Glass>

      <p className="section-label">STAGES · ROUTES GET LONGER EVERY 2 WEEKS</p>
      <div className="stages" ref={strip}>
        {STAGES.map((s) => (
          <div key={s.number} className={`stage ${s.number < current ? "past" : s.number === current ? "now" : ""}`}>
            <span>Stage {s.number}{s.number < current ? " · Done" : s.number === current ? " · Now" : ""}</span>
            <b>{km(s.target * 0.9)}–{km(s.target * 1.1)} {units}</b>
            <small>Days {s.first}–{s.last}</small>
          </div>
        ))}
      </div>
    </div>
  );
}
