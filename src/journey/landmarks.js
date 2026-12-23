// Landmarks along today's route, from Wikipedia (articles with coordinates) — fetched once
// per route on the phone and cached. Keeps places within ~110 m of the path: museums,
// monuments, towers, bridges, parks, places of worship… with Wikipedia's one-line description
// and the opening of the article, which Cinema Story tells as you pass.
import { haversine } from "../ride/ride.js";

const API = "https://en.wikipedia.org/w/api.php";
const CACHE = "wanderlap-landmarks-v1";
const rad = Math.PI / 180;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Distance from a point to the route, and how far along the route its closest point is.
export function project(pts, cum, p) {
  const k = Math.cos(p[0] * rad) * 111320, m = 110540;
  let best = Infinity, along = 0;
  for (let i = 1; i < pts.length; i++) {
    const ax = (pts[i - 1][1] - p[1]) * k, ay = (pts[i - 1][0] - p[0]) * m;
    const bx = (pts[i][1] - p[1]) * k, by = (pts[i][0] - p[0]) * m;
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
    const d = Math.hypot(ax + dx * t, ay + dy * t);
    if (d < best) { best = d; along = cum[i - 1] + (cum[i] - cum[i - 1]) * t; }
  }
  return { d: best, along };
}

export const KINDS = [
  ["Museum", /museum|gallery/i],
  ["Monument", /monument|memorial|statue|obelisk|triumphal|fountain|sculpture/i],
  ["Tower", /tower|lighthouse|skyscraper/i],
  ["Place of worship", /cathedral|church|basilica|mosque|temple|shrine|abbey|synagogue|chapel|monastery|pagoda/i],
  ["Palace", /palace|castle|fort\b|fortress|citadel/i],
  ["Bridge", /bridge/i],
  ["Park", /park|garden|botanic|nature reserve|forest/i],
  ["Square", /square|plaza|piazza/i],
  ["Waterfront", /river|canal|lake|beach|bay|harbou?r|pier|marina|waterfront|promenade/i],
  ["Stage", /theatre|theater|opera|concert hall|arena|stadium/i],
  ["Market", /market|bazaar/i],
  ["University", /university|college/i],
  ["Landmark", /landmark|building|hall|library|house|gate|pavilion|observatory|cemetery|zoo|aquarium/i],
];
const SKIP = /station|street|road|avenue|boulevard|highway|motorway|railway|metro|subway|bus |tram|airport|company|organi[sz]ation|corporation|school|hotel|restaurant|caf[eé]|shop|store|neighbou?rhood|district|borough|suburb|village|ward|parish|constituency|electoral|municipality|event|festival|exposition|fair\b|embassy|consulate|bank|hospital|clinic|airline|brand|band|album|film|novel|person|player|footballer|politician|artist|human settlement|census|former|demolished|disambiguation|apartment|office|headquarters/i;
export const PRIORITY = { Museum: 5, Monument: 5, Tower: 5, "Place of worship": 4, Palace: 5, Bridge: 4, Park: 3, Square: 3, Waterfront: 3, Stage: 3, Market: 3, University: 2, Landmark: 2 };

// Picks up to 8 landmarks, best first, at least 350 m apart. `cands`: [{title, desc, d, at, pos, disambig}]
export function pickLandmarks(cands) {
  const scored = [];
  for (const c of cands) {
    if (!c.desc || c.disambig || SKIP.test(c.desc)) continue;
    const kind = KINDS.find(([, re]) => re.test(`${c.title} ${c.desc}`))?.[0];
    if (kind) scored.push({ ...c, kind, score: PRIORITY[kind] - c.d / 60 });
  }
  scored.sort((a, b) => b.score - a.score);
  const picked = [];
  for (const c of scored) if (picked.length < 8 && picked.every((p) => Math.abs(p.at - c.at) > 350)) picked.push(c);
  return picked
    .map((c) => ({ title: c.title, name: c.title.replace(/ \([^)]*\)$/, ""), kind: c.kind, desc: c.desc[0].toUpperCase() + c.desc.slice(1), at: c.at, pos: c.pos }))
    .sort((a, b) => a.at - b.at);
}

// The first sentences of an article, tidied up and cut at a sentence end where there is one.
export function trimStory(extract, max = 240) {
  const text = (extract || "").replace(/\s+/g, " ").replace(/\(\s*[;,]\s*/g, "(").replace(/ ?\(\s*\)/g, "").trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max), end = cut.search(/[.!?](?=\s+[^.!?]*$)/);
  return end > max / 3 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[,;:]$/, "")}…`;
}

async function api(params) {
  const url = `${API}?${new URLSearchParams({ format: "json", formatversion: "2", origin: "*", ...params })}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch {}
    await sleep(1500 * 2 ** attempt);
  }
  return null;
}

function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE) || "{}"); } catch { return {}; }
}
export function cachedLandmarks(id) {
  return readCache()[id] || null;
}

export async function fetchLandmarks(route) {
  const hit = cachedLandmarks(route.id);
  if (hit) return hit;
  const pts = route.points;
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + haversine(pts[i - 1], pts[i]));
  const total = cum.at(-1);
  const probes = [];
  for (let s = 0; s <= total; s += 2500) probes.push(pts[Math.max(0, cum.findIndex((c) => c >= s))]);
  probes.push(pts.at(-1));
  const found = new Map();
  let ok = 0;
  for (const p of probes) {
    const j = await api({ action: "query", list: "geosearch", gscoord: `${p[0]}|${p[1]}`, gsradius: "1500", gslimit: "500", gsprimary: "primary" });
    if (j) ok++;
    for (const g of j?.query?.geosearch || []) {
      if (found.has(g.pageid)) continue;
      const { d, along } = project(pts, cum, [g.lat, g.lon]);
      if (d <= 110 && along > 120 && along < total - 60) found.set(g.pageid, { title: g.title, pos: [g.lat, g.lon], d, at: Math.round(along) });
    }
    await sleep(150);
  }
  if (!ok) throw new Error("offline");
  const ids = [...found.keys()];
  for (let i = 0; i < ids.length; i += 50) {
    const j = await api({ action: "query", prop: "description|pageprops", ppprop: "disambiguation", pageids: ids.slice(i, i + 50).join("|") });
    for (const p of j?.query?.pages || []) {
      const c = found.get(p.pageid);
      if (c) { c.desc = p.description || ""; c.disambig = !!p.pageprops && "disambiguation" in p.pageprops; }
    }
  }
  const list = pickLandmarks([...found.values()]);
  if (list.length) {
    const j = await api({ action: "query", prop: "extracts", exintro: "1", explaintext: "1", exsentences: "2", exlimit: "max", titles: list.map((l) => l.title).join("|") });
    for (const p of j?.query?.pages || []) {
      const l = list.find((x) => x.title === p.title), story = trimStory(p.extract);
      if (l && story) l.story = story;
    }
  }
  try {
    const all = readCache();
    all[route.id] = list;
    const keys = Object.keys(all);
    if (keys.length > 40) for (const k of keys.slice(0, keys.length - 40)) delete all[k];
    localStorage.setItem(CACHE, JSON.stringify(all));
  } catch {}
  return list;
}
