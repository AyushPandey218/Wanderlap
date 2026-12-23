import { Bike, Check, Download, Flame, Lock, Share2, RotateCcw, Landmark, Trophy } from "lucide-react";
import Sheet from "../ui/Sheet.jsx";
import Segmented from "../ui/Segmented.jsx";
import Stamp from "../ui/Stamp.jsx";
import { stamps } from "../journey/passport.js";
import { renderCard, renderSticker, shareCanvas } from "../share/card.js";
import { downloadGPX } from "../export/gpx.js";
import { getSamples } from "../account/samples.js";
import { unpackSamples } from "../account/records.js";
import { Glass } from "../glass/Glass.jsx";
import MiniMap from "../map/MiniMap.jsx";
import { streak, totals } from "../journey/journey.js";
import { getRoute } from "../journey/routes.js";
import { clock, dist } from "../lib/format.js";
import { useEffect, useState } from "react";

export default function Complete({ record, journey, today, onDone, onMessage }) {
  const units = journey.settings.units;
  const [points, setPoints] = useState(null);
  useEffect(() => { getRoute(record.routeId).then((r) => setPoints(r.points)).catch(() => onMessage("Route unavailable. Reopen the ride to retry.")); }, [record.routeId]);
  const counted = record.completed;
  const t = totals(journey);
  const s = streak(journey, today);
  const avg = record.seconds > 0 ? (record.meters / record.seconds) * 3.6 : 0;
  const avgShown = units === "mi" ? avg / 1.609344 : avg;
  const stamp = record.newStamp ? stamps(journey).find((x) => x.country === record.country) : null;

  function loadRideSamples() {
    if (Array.isArray(record.samples) && record.samples.length > 0) return record.samples;
    const packed = getSamples(record.id);
    return packed ? unpackSamples(packed) : [];
  }

  // Share card: rendered on demand; offered automatically on checkpoint days and after a demo ride.
  const [card, setCard] = useState(null); // { kind, url, canvas } | "loading"
  const [kind, setKind] = useState("invoice"); // invoice | sticker
  const [sharing, setSharing] = useState(false);
  async function openCard(wanted) {
    if (!points) return;
    setKind(wanted);
    setCard("loading");
    try {
      const canvas = wanted === "sticker" ? await renderSticker({ record, points, units }) : await renderCard({
        record,
        points,
        check: record.check,
        totals: record.demo ? null : t,
        streak: record.demo ? null : s,
        units,
        weather: record.weather || null,
        samples: loadRideSamples(),
        elevation: record.elevation ?? null,
        maxGrade: record.maxGrade ?? null,
      });
      setCard({ kind: wanted, canvas, url: canvas.toDataURL("image/png") });
    } catch { setCard(null); onMessage("Could not create the card. Try again."); }
  }
  useEffect(() => {
    if (!(record.check || record.demo) || !points) return;
    const id = setTimeout(() => openCard("invoice"), 1400);
    return () => clearTimeout(id);
  }, [points]);
  async function share() {
    if (!card?.canvas) return;
    setSharing(true);
    try { await shareCanvas(card.canvas, record.day, card.kind); } catch { onMessage("Sharing cancelled or unavailable."); }
    setSharing(false);
  }
  const [saving, setSaving] = useState(false);
  async function exportGpx() {
    if (!points || saving) return;
    setSaving(true);
    try {
      const result = await downloadGPX({ record, routePoints: points, samples: loadRideSamples() });
      onMessage(result.cancelled ? "Save cancelled." : result.saved ? "GPX saved." : "GPX download started.");
    } catch { onMessage("GPX save failed. Try another folder."); }
    finally { setSaving(false); }
  }
  return (
    <div className="complete" data-glass-alpha="">
      <header className="complete-head">
        <div className={`badge ${counted ? "" : "muted-badge"}`}>{counted ? <Check size={30} strokeWidth={2.6} /> : <RotateCcw size={26} />}</div>
        <p className="eyebrow">{record.demo ? "DEMO RIDE COMPLETE" : counted ? `DAY ${record.day} COMPLETE` : "RIDE SAVED"}</p>
        <h1>{counted ? <>You rode<br />{record.name}.</> : "Not quite there."}</h1>
        <p className="muted">{record.city}, {record.country}{counted && !record.demo && t.countries ? ` · ${t.countries} ${t.countries === 1 ? "country" : "countries"} so far` : ""}</p>
      </header>

      <Glass as="section" className="card result-card" tint={0.3}>
        {points && <MiniMap points={points} className="result-map" label={`Map of ${record.name}`} />}
        <div className="six">
          <div><b>{dist(record.meters, units).value}<small> {units}</small></b><span>Distance</span></div>
          <div><b>{clock(record.seconds)}</b><span>Ride time</span></div>
          <div><b>{avgShown.toFixed(1)}</b><span>Avg {units === "mi" ? "mph" : "km/h"}</span></div>
          <div><b>{record.avgCadence ?? "–"}</b><span>Avg rpm</span></div>
          <div><b>{record.avgPower ?? "–"}<small> W</small></b><span>Avg power</span></div>
          <div><b>{record.avgHeartRate ?? record.energy ?? "–"}</b><span>{record.avgHeartRate != null ? "Avg bpm" : "kcal"}</span></div>
        </div>
      </Glass>

      {stamp && (
        <Glass className="card stamp-card" tint={0.3}>
          <Stamp stamp={stamp} size={92} className="stamp-new" />
          <div><span className="eyebrow">NEW PASSPORT STAMP</span><b>{record.country}</b><span className="muted small">Your first ride in {record.country}.</span></div>
        </Glass>
      )}

      {record.check && (
        <Glass className="card row-card checkpoint-card" tint={0.3}>
          <Trophy size={22} className="warm" aria-hidden="true" />
          <div className="grow"><b>{record.check.title}</b><span className="muted small">{record.check.sub}</span></div>
          <button className="pill-button" onClick={() => openCard("invoice")} disabled={!points}>Share</button>
        </Glass>
      )}

      {record.landmarks?.length > 0 && (
        <Glass as="section" className="card sights-card" tint={0.32} aria-label="Sights you passed">
          <b>Sights you passed</b>
          <ul>
            {record.landmarks.map((l) => (<li key={l.name}><Landmark size={15} aria-hidden="true" /><span>{l.name}</span><small>{l.kind}</small></li>))}
          </ul>
          <span className="fine">From Wikipedia</span>
        </Glass>
      )}

      {record.demo ? (
        <Glass className="card row-card" tint={0.32}>
          <Bike size={22} className="cool" aria-hidden="true" />
          <div><b>This was a simulated ride</b><span className="muted small">It isn’t saved and doesn’t change your journey, streak or totals. Connect a bike to ride it for real.</span></div>
        </Glass>
      ) : counted ? (
        <>
          <div className="pair" data-glass-alpha="">
            <Glass className="mini-stat warm-card" tint={0.32}><Flame size={20} className="warm" aria-hidden="true" /><div><b>{s}-day streak</b><span>Keep it going tomorrow</span></div></Glass>
            <Glass className="mini-stat" tint={0.32}><div><b>{dist(t.meters, units, 1).value} {units}</b><span>Journey total</span></div></Glass>
          </div>
          <Glass className="card row-card" tint={0.32}>
            <Lock size={22} className="cool" aria-hidden="true" />
            <div><b>Day {record.day + 1} unlocks tomorrow</b><span className="muted small">Your next route stays a surprise until then.</span></div>
          </Glass>
        </>
      ) : (
        <Glass className="card row-card" tint={0.32}>
          <RotateCcw size={22} className="cool" aria-hidden="true" />
          <div><b>{`Day ${journey.day} is still waiting`}</b>
            <span className="muted small">Finish the whole route to unlock the next day. It stays yours until you do.</span></div>
        </Glass>
      )}

      <div className="complete-actions">
        <button className="primary big" onClick={onDone}>Done</button>
        <button className="square-button big" aria-label="Export GPX" title="Export GPX" onClick={exportGpx} disabled={!points || saving}><Download size={20} /></button>
        {counted && <button className="square-button big" aria-label="Share ride" onClick={() => openCard("invoice")} disabled={!points}><Share2 size={20} /></button>}
      </div>

      {card && (
        <Sheet title={record.check ? record.check.title : record.demo ? "Share this demo ride" : `Share Day ${record.day}`} onClose={() => setCard(null)}>
          <Segmented className="card-kind" label="Share as" options={[["invoice", "Ride Invoice"], ["sticker", "Sticker"]]} value={kind} onChange={openCard} />
          <div className="card-preview">
            {card === "loading" ? <div className="card-img skeleton" /> : (
              <img className={`card-img ${card.kind}`} src={card.url} alt={`${card.kind === "sticker" ? "Transparent sticker" : "Ride Invoice"} for ${record.demo ? "this demo ride" : `Day ${record.day}`}`} />
            )}
          </div>
          {kind === "sticker" && <p className="muted small card-hint">See-through PNG. Lay it over your own photo.</p>}
          <div className="sheet-actions">
            <button className="primary" onClick={share} disabled={card === "loading" || sharing}><Share2 size={17} aria-hidden="true" /> {sharing ? "Opening…" : "Share"}</button>
            <button className="secondary" onClick={exportGpx} disabled={!points || saving}><Download size={16} aria-hidden="true" /> Export GPX</button>
            <button className="secondary" onClick={() => setCard(null)}>Not now</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
