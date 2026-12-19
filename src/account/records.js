// How Wanderlap data looks in the spreadsheet. Pure functions: app data <-> sheet rows.
//   Rides    — one readable row per ride
//   RideData — ride ID + every 5 s sample (time, distance, speed, cadence, power[, heartRate]) packed in one cell
//   Journey  — where the journey stands (key / value)
//   Profile  — name, weight and settings (key / value)

export const TABS = ["Rides", "RideData", "Journey", "Profile"];

export const RIDE_HEADER = [
  "Ride ID", "Date", "Journey day", "Route", "City", "Country", "Distance (km)", "Ride time", "Avg speed (km/h)",
  "Avg cadence (rpm)", "Avg power (W)", "Energy (kcal)", "Top speed (km/h)", "Completed", "Route ID",
  "Start lat", "Start lon", "Sights passed", "Recorded at", "Average heart rate (bpm)",
];
export const DATA_HEADER = ["Ride ID", "Samples (seconds,metres,km/h×10,rpm,watts[,bpm]; …)"];
export const KV_HEADER = ["Field", "Value"];

const n = (v) => (v === "" || v === null || v === undefined ? null : Number(v));
export function hms(s) {
  s = Math.round(s || 0);
  const p = (x) => String(x).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}
export function seconds(t) {
  if (typeof t === "number") return t;
  const [h = 0, m = 0, s = 0] = String(t || "0").split(":").map(Number);
  return h * 3600 + m * 60 + s;
}

export function rideToRow(r) {
  const avg = r.seconds > 0 ? (r.meters / r.seconds) * 3.6 : 0;
  return [
    r.id, r.on || (r.date || "").slice(0, 10), r.day ?? "", r.name, r.city, r.country,
    +(r.meters / 1000).toFixed(3), hms(r.seconds), +avg.toFixed(1),
    r.avgCadence ?? "", r.avgPower ?? "", r.energy ?? "", +(r.peakSpeed || 0).toFixed(1),
    r.completed ? "Yes" : "No", r.routeId, r.start?.[0] ?? "", r.start?.[1] ?? "",
    (r.landmarks || []).map((l) => `${l.name} (${l.kind})`).join("; "), r.date || "", r.avgHeartRate ?? "",
  ];
}

export function rowToRide(row) {
  const get = (i) => (row[i] === undefined ? "" : row[i]);
  if (!get(0)) return null;
  const sights = String(get(17) || "").split("; ").filter(Boolean).map((s) => {
    const m = s.match(/^(.*) \(([^)]*)\)$/);
    return m ? { name: m[1], kind: m[2] } : { name: s, kind: "" };
  });
  const lat = n(get(15)), lon = n(get(16));
  return {
    id: String(get(0)), on: String(get(1)), day: n(get(2)) ?? undefined, name: String(get(3)), city: String(get(4)), country: String(get(5)),
    meters: Math.round((n(get(6)) || 0) * 1000), seconds: seconds(get(7)),
    avgHeartRate: n(get(19)), avgCadence: n(get(9)), avgPower: n(get(10)), energy: n(get(11)), peakSpeed: n(get(12)) || 0,
    completed: get(13) === "Yes" || get(13) === true, routeId: String(get(14)),
    start: lat !== null && lon !== null ? [lat, lon] : null,
    landmarks: sights, date: String(get(18) || `${get(1)}T12:00:00`),
  };
}

// Samples: [{ t, d, s, c, p, h? }] -> "t,d,s,c,p[,h];…" (integers; speed in tenths of km/h).
// Backward-compatible: omits the 6th column when h is absent so legacy 5-column packs stay identical.
export function packSamples(samples = []) {
  return samples
    .map((x) => {
      const base = [Math.round(x.t), Math.round(x.d), Math.round((x.s || 0) * 10), x.c ?? "", x.p ?? ""];
      if (typeof x.h === "number" && Number.isFinite(x.h) && x.h > 0) base.push(Math.round(x.h));
      return base.join(",");
    })
    .join(";");
}
export function unpackSamples(text = "") {
  if (!text) return [];
  return String(text).split(";").map((part) => {
    const [t, d, s, c, p, h] = part.split(",");
    const out = { t: +t, d: +d, s: +s / 10, c: c === "" ? null : +c, p: p === "" ? null : +p };
    if (h !== undefined && h !== "") out.h = +h;
    return out;
  });
}

export function journeyToKV(j) {
  return [
    ["Started on", j.startedOn],
    ["Current day", j.day],
    ["Last completed on", j.lastCompletedOn || ""],
    ["Today’s route ID", j.assignment?.routeId || ""],
    ["Route assigned for day", j.assignment?.day ?? ""],
    ["Route assigned on", j.assignment?.assignedOn || ""],
    ["Ridden route IDs", j.ridden.join(", ")],
    ["Updated", new Date().toISOString()],
  ];
}
export function kvToJourney(rows) {
  const m = Object.fromEntries(rows.filter((r) => r[0]).map((r) => [r[0], r[1] ?? ""]));
  if (!m["Started on"]) return null;
  const routeId = m["Today’s route ID"];
  return {
    startedOn: String(m["Started on"]),
    day: Number(m["Current day"]) || 1,
    lastCompletedOn: m["Last completed on"] ? String(m["Last completed on"]) : null,
    assignment: routeId ? { routeId: String(routeId), day: Number(m["Route assigned for day"]), assignedOn: String(m["Route assigned on"]) } : null,
    ridden: String(m["Ridden route IDs"] || "").split(",").map((s) => s.trim()).filter(Boolean),
  };
}

const yes = (v) => (v ? "Yes" : "No");
export function profileToKV(j) {
  const s = j.settings, a = j.account || {};
  return [
    ["Name", a.name || ""],
    ["Email", a.email || ""],
    ["Weight (kg)", s.weight ?? ""],
    ["Units", s.units],
    ["Keep screen on while riding", yes(s.keepAwake)],
    ["3D buildings", yes(s.buildings)],
    ["Ride reminders", yes(s.reminder)],
  ];
}
export function kvToSettings(rows) {
  const m = Object.fromEntries(rows.filter((r) => r[0]).map((r) => [r[0], r[1] ?? ""]));
  const out = {};
  if (m["Units"] === "km" || m["Units"] === "mi") out.units = m["Units"];
  if (m["Weight (kg)"] !== "" && m["Weight (kg)"] !== undefined) out.weight = Number(m["Weight (kg)"]) || undefined;
  for (const [k, key] of [["Keep screen on while riding", "keepAwake"], ["3D buildings", "buildings"], ["Ride reminders", "reminder"], ["Daily reminder", "reminder"]])
    if (m[k] === "Yes" || m[k] === "No") out[key] = m[k] === "Yes";
  return out;
}

// Combine the phone's journey with what's in the sheet (first sign-in on a phone).
// Rides: union by ID. Journey position: whichever is further along. Settings: the sheet's,
// unless this phone already has rides of its own.
export function mergeJourney(local, remote) {
  const ids = new Set(local.rides.map((r) => r.id));
  const rides = [...local.rides, ...remote.rides.filter((r) => !ids.has(r.id))]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const useRemote = remote.journey && remote.journey.day > local.day;
  const pos = useRemote ? remote.journey : {};
  const settings = local.rides.length ? local.settings : { ...local.settings, ...remote.settings };
  return {
    ...local,
    ...pos,
    ridden: [...new Set([...local.ridden, ...(remote.journey?.ridden || [])])],
    rides,
    settings,
  };
}
