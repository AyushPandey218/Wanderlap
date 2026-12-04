// Route pools ship inside the app, one lazily-loaded file per stage.
import { decode } from "../lib/polyline.js";
import { haversine } from "../ride/ride.js";

const files = import.meta.glob("../data/routes/stage-*.json", { import: "default" });
const cache = new Map();

export const stageOfRoute = (id) => Number(id.slice(1, 3));

export async function loadStage(stage) {
  if (cache.has(stage)) return cache.get(stage);
  const key = `../data/routes/stage-${String(stage).padStart(2, "0")}.json`;
  if (!files[key]) throw new Error(`Stage ${stage} routes are missing`);
  const routes = await files[key]();
  cache.set(stage, routes);
  return routes;
}

// Decodes geometry for riding; maneuver `at` values are metres along these points.
export function prepare(raw) {
  const points = decode(raw.line);
  let length = 0;
  for (let i = 1; i < points.length; i++) length += haversine(points[i - 1], points[i]);
  const maneuvers = raw.maneuvers.map((m) => ({ ...m, at: Math.min(m.at, length) }));
  return { ...raw, points, maneuvers, length };
}

export async function getRoute(id) {
  const pool = await loadStage(stageOfRoute(id));
  const raw = pool.find((r) => r.id === id);
  if (!raw) throw new Error(`Route ${id} not found`);
  return prepare(raw);
}
