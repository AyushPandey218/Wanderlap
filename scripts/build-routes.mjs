// Generates the stage route pools from the free OpenStreetMap bicycle router
// (routing.openstreetmap.de, FOSSGIS). Run once at build time, never from the app.
// Usage: node scripts/build-routes.mjs [--stage N] [--per-stage 16]
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { STAGES, stageTarget } from "../src/journey/stages.js";
import { encode } from "../src/lib/polyline.js";
import { CITIES } from "./cities.mjs";
import { routeTitle } from "../src/journey/naming.js";

const ROUTER = "https://routing.openstreetmap.de/routed-bike/route/v1/driving";
const OUT = new URL("../src/data/routes/", import.meta.url);
const args = process.argv.slice(2);
const only = args.includes("--stage") ? Number(args[args.indexOf("--stage") + 1]) : null;
const PER_STAGE = args.includes("--per-stage") ? Number(args[args.indexOf("--per-stage") + 1]) : 16;
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R = 6371000, rad = Math.PI / 180;
function hav(a, b) {
  const dl = (b[1] - a[1]) * rad, dp = (b[0] - a[0]) * rad;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
function offset([lat, lng], meters, bearing) {
  const d = meters / R, b = bearing * rad, p = lat * rad, l = lng * rad;
  const p2 = Math.asin(Math.sin(p) * Math.cos(d) + Math.cos(p) * Math.sin(d) * Math.cos(b));
  const l2 = l + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p), Math.cos(d) - Math.sin(p) * Math.sin(p2));
  return [p2 / rad, l2 / rad];
}
// Deterministic PRNG so a rerun reproduces the same catalogue.
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
// Douglas-Peucker on a local equirectangular projection, keeping forced indices.
function simplify(points, keep, tol = 3) {
  const lat0 = points[0][0] * rad;
  const xy = points.map(([la, ln]) => [ln * rad * R * Math.cos(lat0), la * rad * R]);
  const mark = new Uint8Array(points.length);
  mark[0] = mark[points.length - 1] = 1;
  keep.forEach((i) => (mark[i] = 1));
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let max = 0, at = -1;
    const [ax, ay] = xy[a], [bx, by] = xy[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * xy[i][0] - dx * xy[i][1] + bx * ay - by * ax) / len;
      if (d > max) (max = d), (at = i);
    }
    if (max > tol) (mark[at] = 1), stack.push([a, at], [at, b]);
    else for (let i = a + 1; i < b; i++) if (mark[i]) { stack.push([a, i], [i, b]); break; }
  }
  return [...mark.keys()].filter((i) => mark[i]);
}

async function route(from, to) {
  const url = `${ROUTER}/${from[1]},${from[0]};${to[1]},${to[0]}?overview=false&steps=true&geometries=geojson`;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "Wanderlap-route-build (student project)" } });
      if (res.status === 429 || res.status >= 500) { await sleep(5000 * (attempt + 1)); continue; }
      const json = await res.json();
      if (json.code !== "Ok") return null;
      return json;
    } catch { await sleep(3000); }
  }
  return null;
}

function pack(json, city, id) {
  const r = json.routes[0];
  const steps = r.legs[0].steps;
  const points = [], keep = [], marks = [];
  const streets = new Map();
  for (const step of steps) {
    const coords = step.geometry.coordinates.map(([ln, la]) => [la, ln]);
    if (step.name) streets.set(step.name, (streets.get(step.name) || 0) + step.distance);
    const joins = points.length && coords.length && hav(points.at(-1), coords[0]) < 0.5;
    const startIndex = joins ? points.length - 1 : points.length;
    coords.forEach((c, i) => {
      if (joins && i === 0) return;
      points.push(c);
    });
    if (!points.length) continue;
    keep.push(startIndex);
    marks.push({ index: startIndex, step });
  }
  const kept = simplify(points, keep);
  const map = new Map(kept.map((orig, i) => [orig, i]));
  const pts = kept.map((i) => points[i]);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + hav(pts[i - 1], pts[i]));
  const maneuvers = marks
    .map(({ index, step }) => ({
      at: Math.round(cum[map.get(index)] * 10) / 10,
      type: step.maneuver.type,
      modifier: step.maneuver.modifier || "",
      ...(step.maneuver.exit ? { exit: step.maneuver.exit } : {}),
      name: step.name || "",
    }))
    .filter((m, i, all) => i === 0 || m.type === "arrive" || !(m.type === "new name" || (m.type === "continue" && m.modifier === "straight")) );
  return {
    id,
    city: city.name,
    country: city.country,
    region: city.region,
    ...routeTitle(maneuvers, cum.at(-1), city.name),
    length: Math.round(cum.at(-1)),
    turns: maneuvers.filter((m) => !["depart", "arrive"].includes(m.type)).length,
    line: encode(pts),
    maneuvers,
  };
}

async function buildStage(stage) {
  const file = new URL(`stage-${String(stage).padStart(2, "0")}.json`, OUT);
  const existing = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
  const target = stageTarget(stage);
  const rand = rng(stage * 7919);
  const routes = [...existing];
  const usedCities = new Set(routes.map((r) => r.city));
  let tries = 0;
  while (routes.length < PER_STAGE && tries < PER_STAGE * 8) {
    tries++;
    const pool = CITIES.filter((c) => !usedCities.has(c.name));
    const city = (pool.length ? pool : CITIES)[Math.floor(rand() * (pool.length || CITIES.length))];
    const start = offset(city.at, rand() * 900, rand() * 360);
    const end = offset(start, target * (0.62 + rand() * 0.12), rand() * 360);
    const json = await route(start, end);
    await sleep(1100);
    if (!json) continue;
    const r = json.routes[0];
    const snapOk = json.waypoints.every((w) => w.distance < 250);
    if (!snapOk || r.distance < target * 0.88 || r.distance > target * 1.12) continue;
    const id = `s${String(stage).padStart(2, "0")}-${city.slug}-${routes.length + 1}`;
    const packed = pack(json, city, id);
    if (packed.maneuvers.length < 2) continue;
    routes.push(packed);
    usedCities.add(city.name);
    writeFileSync(file, JSON.stringify(routes));
    console.log(`stage ${stage}: ${routes.length}/${PER_STAGE} ${city.name} ${(packed.length / 1000).toFixed(2)} km (target ${(target / 1000).toFixed(1)})`);
  }
  return routes.length;
}

const stages = only ? [only] : STAGES.map((s) => s.number);
for (const s of stages) {
  const n = await buildStage(s);
  if (n < PER_STAGE) console.log(`stage ${s}: only ${n} routes found`);
}
console.log("done");
