// The route as a smooth line in a local metric space: x east, z south, one unit = one metre.
// Distances along it match the ride's metres, which are measured with the same earth radius.
import { haversine } from "../ride/ride.js";

const M_PER_DEG = (6371000 * Math.PI) / 180;
const CELL = 64;
const STEP = 8;

export function createPath(points) {
  const [lat0, lng0] = points[0], k = Math.cos((lat0 * Math.PI) / 180);
  const project = (lat, lng) => [(lng - lng0) * k * M_PER_DEG, -(lat - lat0) * M_PER_DEG];
  const unproject = (x, z) => [lat0 - z / M_PER_DEG, lng0 + x / (k * M_PER_DEG)];
  const xy = [], cum = [];
  let length = 0;
  points.forEach((p, i) => {
    if (i) {
      const d = haversine(points[i - 1], p);
      if (d < 0.01) return;
      length += d;
    }
    xy.push(project(...p));
    cum.push(length);
  });

  // Position on the original line; past either end it carries straight on.
  function raw(m) {
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= m) lo = mid;
      else hi = mid;
    }
    const t = (m - cum[lo]) / (cum[hi] - cum[lo]);
    return [xy[lo][0] + (xy[hi][0] - xy[lo][0]) * t, xy[lo][1] + (xy[hi][1] - xy[lo][1]) * t];
  }
  // Corners rounded over about 16 m, so the rider and the camera don't snap round them.
  function at(m) {
    let x = 0, z = 0;
    for (let i = -2; i <= 2; i++) {
      const p = raw(m + i * 4);
      x += p[0] / 5;
      z += p[1] / 5;
    }
    return [x, z];
  }
  // Unit direction of travel.
  function direction(m) {
    const a = at(m - 3), b = at(m + 4), dx = b[0] - a[0], dz = b[1] - a[1], d = Math.hypot(dx, dz) || 1;
    return [dx / d, dz / d];
  }

  const grid = new Map();
  for (let m = 0; m <= length; m += STEP) {
    const [x, z] = at(m), key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push([x, z, m]);
  }
  // Points of the route within `radius` of a place, as [x, z, metres along].
  function near(x, z, radius) {
    const out = [], n = Math.ceil(radius / CELL), cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let i = cx - n; i <= cx + n; i++)
      for (let j = cz - n; j <= cz + n; j++)
        for (const p of grid.get(`${i},${j}`) || []) if (Math.hypot(p[0] - x, p[1] - z) <= radius) out.push(p);
    return out;
  }
  const distance = (x, z, radius) => near(x, z, radius).reduce((d, p) => Math.min(d, Math.hypot(p[0] - x, p[1] - z)), Infinity);

  return { length, project, unproject, at, direction, near, distance };
}

// The way the camera should face at a distance along the path, in radians. It looks from just behind
// the rider to a little ahead, except where the path doubles back and that says nothing.
export function headingAt(path, m) {
  const a = path.at(m - 6), b = path.at(m + 9), dx = b[0] - a[0], dz = b[1] - a[1];
  if (Math.hypot(dx, dz) > 6) return Math.atan2(dz, dx);
  const [x, z] = path.direction(m);
  return Math.atan2(z, x);
}
// Part of the way from one angle to another, the short way round.
export const turnTowards = (from, to, share) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * share;

// Ride distance arrives a few times a second, in steps. This turns it into steady motion by
// carrying on at the measured rate and easing towards the latest distance.
export function createTracker(start = 0) {
  let position = start, target = start, speed = 0, since = 0;
  return {
    get position() { return position; },
    get speed() { return speed; },
    update(next, dt) {
      since += dt;
      if (next !== target) {
        if (Math.abs(next - target) > 400) { position = next; speed = 0; } // resumed or skipped elsewhere
        else speed += ((next - target) / Math.max(since, 0.05) - speed) * 0.35;
        target = next;
        since = 0;
      } else if (since > 0.6) speed *= Math.exp(-4 * dt);
      position += speed * dt + (target - position) * (1 - Math.exp(-1.5 * dt));
      return position;
    },
  };
}
