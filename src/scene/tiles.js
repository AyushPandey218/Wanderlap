// Real buildings, streets, parks and water around the route, from the same OpenFreeMap vector
// tiles the ride map uses (OpenMapTiles schema), turned into shapes in the route's metric space.
import { VectorTile, classifyRings } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";

export const ZOOM = 14;
const TILEJSON = "https://tiles.openfreemap.org/planet";
const NEAR = 170; // metres either side of the route
const SKYLINE = 420; // tall buildings are kept from further away
const ROAD_WIDTH = { motorway: 14, trunk: 12, primary: 11, secondary: 10, tertiary: 9, minor: 7, busway: 7, service: 4, track: 3, path: 2.4 };

const N = 2 ** ZOOM;
export const tileX = (lng) => ((lng + 180) / 360) * N;
export const tileY = (lat) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * N;
const lngOf = (x) => (x / N) * 360 - 180;
const latOf = (y) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / N))) * 180) / Math.PI;

// The tile that holds a place in the scene.
export function tileAt(path, x, z) {
  const [lat, lng] = path.unproject(x, z);
  return `${Math.floor(tileX(lng))}/${Math.floor(tileY(lat))}`;
}

// Tiles touched by the route between two distances, plus a margin for what stands beside it.
export function tilesAlong(path, from, to, margin = 200) {
  const keys = new Set();
  for (let m = Math.max(0, from); m <= Math.min(path.length, to); m += 100) {
    const [x, z] = path.at(m);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]])
      keys.add(tileAt(path, x + dx * margin, z + dz * margin));
  }
  return [...keys];
}

export function insideRing(ring, x, z) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}
function edgeDistance(ring, x, z) {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[j], dx = ring[i][0] - ax, dz = ring[i][1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
}

// A building the route runs through (an arcade, a station roof, a mapping offset) would swallow
// the rider and the camera, so it is left out.
export function blocksRoute(path, ring, clearance = 3.2) {
  const c = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);
  const reach = Math.max(...ring.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1])));
  return path.near(c[0], c[1], reach + 10).some(([x, z]) => insideRing(ring, x, z) || edgeDistance(ring, x, z) < clearance);
}

export function decodeTile(data, key, path) {
  const [tx, ty] = key.split("/").map(Number);
  const { layers } = new VectorTile(new PbfReader(new Uint8Array(data)));
  const out = { buildings: [], roads: [], parks: [], water: [] };
  const each = (name, use) => { const l = layers[name]; for (let i = 0; i < (l?.length || 0); i++) use(l.feature(i), l.extent); };
  const place = (extent) => (p) => path.project(latOf(ty + p.y / extent), lngOf(tx + p.x / extent));
  const open = (ring) => ring.slice(0, -1); // rings repeat their first point

  each("building", (f, extent) => {
    const height = Math.max(3, Number(f.properties.render_height) || 8), base = Math.max(0, Number(f.properties.render_min_height) || 0);
    if (f.properties.hide_3d || height - base < 1) return;
    for (const rings of classifyRings(f.loadGeometry())) {
      const outer = rings[0];
      if (outer.length < 4) continue;
      // Tiles overlap at their edges: a building belongs to the tile that holds its middle.
      const xs = outer.map((p) => p.x), ys = outer.map((p) => p.y);
      const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
      if (mx < 0 || my < 0 || mx >= extent || my >= extent) continue;
      const [cx, cz] = place(extent)({ x: mx, y: my });
      const distance = path.distance(cx, cz, height > 45 ? SKYLINE : NEAR);
      if (distance === Infinity) continue;
      const shape = rings.map((r) => open(r).map(place(extent)));
      if (base < 5 && distance < 90 && blocksRoute(path, shape[0])) continue;
      out.buildings.push({ rings: shape, height, base, distance });
    }
  });
  each("transportation", (f, extent) => {
    const width = ROAD_WIDTH[f.properties.class];
    if (!width || f.properties.brunnel === "tunnel" || f.type !== 2) return;
    for (const line of f.loadGeometry()) {
      const pts = line.map(place(extent));
      if (pts.some(([x, z]) => path.distance(x, z, 220) < Infinity)) out.roads.push({ points: pts, width });
    }
  });
  const areas = (into, accept) => (f, extent) => {
    if (f.type !== 3 || !accept(f.properties)) return;
    for (const rings of classifyRings(f.loadGeometry())) if (rings[0].length >= 4) into.push(rings.map((r) => open(r).map(place(extent))));
  };
  each("landcover", areas(out.parks, (p) => ["wood", "grass"].includes(p.class)));
  each("water", areas(out.water, (p) => p.brunnel !== "tunnel"));
  return out;
}

let template;
export async function fetchTile(key, signal) {
  template ||= fetch(TILEJSON).then((r) => { if (!r.ok) throw new Error(`tiles ${r.status}`); return r.json(); }).then((j) => j.tiles[0]);
  template.catch(() => (template = null));
  const [x, y] = key.split("/");
  const res = await fetch((await template).replace("{z}", ZOOM).replace("{x}", x).replace("{y}", y), { signal });
  if (res.status === 404 || res.status === 204) return null; // open sea
  if (!res.ok) throw new Error(`tile ${res.status}`);
  return res.arrayBuffer();
}

// Stand-in street for when the tiles can't be loaded: plain blocks along both sides.
export function madeUpBlocks(path, from, to) {
  const buildings = [];
  for (const side of [-1, 1]) {
    for (let m = Math.max(0, from); m < Math.min(path.length, to); ) {
      const n = Math.abs(Math.sin(m * 12.9898 + side * 78.233) * 43758.5453) % 1;
      const wide = 10 + n * 16, deep = 12 + ((n * 7) % 1) * 10, height = 7 + ((n * 13) % 1) ** 2 * 34;
      const [x, z] = path.at(m + wide / 2), [dx, dz] = path.direction(m + wide / 2);
      const corner = (along, across) => [x + dx * along - dz * across * side, z + dz * along + dx * across * side];
      const ring = [corner(-wide / 2, 9), corner(wide / 2, 9), corner(wide / 2, 9 + deep), corner(-wide / 2, 9 + deep)];
      if (!blocksRoute(path, ring, 6)) buildings.push({ rings: [ring], height, base: 0, distance: 9 });
      m += wide + 1 + ((n * 5) % 1) * 5;
    }
  }
  return { buildings, roads: [], parks: [], water: [] };
}
