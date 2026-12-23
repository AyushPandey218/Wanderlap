// Turns decoded shapes into as few meshes as possible: one draw call per kind of thing per tile.
import { BufferAttribute, BufferGeometry, Matrix4, Quaternion, ShapeUtils, Vector2, Vector3 } from "three";
import { insideRing } from "./tiles.js";
import { ROAD_HALF } from "./materials.js";

function geometry(attributes, index) {
  const g = new BufferGeometry();
  for (const [name, [data, size]] of Object.entries(attributes)) g.setAttribute(name, new BufferAttribute(new Float32Array(data), size));
  g.setIndex(index);
  return g;
}

export function buildingGeometry(buildings) {
  const position = [], aFace = [], aWall = [], index = [];
  const vertex = (x, y, z, face, u) => { position.push(x, y, z); aFace.push(...face); aWall.push(u, y); return position.length / 3 - 1; };
  buildings.forEach(({ rings, height, base, distance }) => {
    const seed = Math.abs(Math.sin(rings[0][0][0] * 12.9898 + rings[0][0][1] * 78.233) * 43758.5453) % 1;
    const close = Math.max(0, Math.min(1, (45 - distance) / 25));
    for (const ring of rings) {
      let along = 0;
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < 0.05) return;
        // Walls catch the sky glow differently by direction, which is what makes corners readable.
        const face = [seed, 0.72 + (0.28 * (b[1] - a[1])) / len, close];
        const v = [vertex(a[0], base, a[1], face, along), vertex(b[0], base, b[1], face, along + len), vertex(b[0], height, b[1], face, along + len), vertex(a[0], height, a[1], face, along)];
        index.push(v[0], v[1], v[2], v[0], v[2], v[3]);
        along += len;
      });
    }
    const [outer, ...holes] = rings.map((r) => r.map((p) => new Vector2(p[0], p[1])));
    const first = position.length / 3;
    [outer, ...holes].flat().forEach((p) => vertex(p.x, height, p.y, [seed, 0, close], 0));
    for (const t of ShapeUtils.triangulateShape(outer, holes)) index.push(...t.map((i) => first + i));
  });
  return geometry({ position: [position, 3], aFace: [aFace, 3], aWall: [aWall, 2] }, index);
}

export function areaGeometry(areas) {
  const position = [], index = [];
  for (const rings of areas) {
    const [outer, ...holes] = rings.map((r) => r.map((p) => new Vector2(p[0], p[1])));
    const first = position.length / 3;
    [outer, ...holes].flat().forEach((p) => position.push(p.x, 0, p.y));
    for (const t of ShapeUtils.triangulateShape(outer, holes)) index.push(...t.map((i) => first + i));
  }
  return geometry({ position: [position, 3] }, index);
}

export function streetGeometry(roads) {
  const position = [], index = [];
  for (const { points, width } of roads) {
    const h = width / 2;
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1], [bx, bz] = points[i], len = Math.hypot(bx - ax, bz - az);
      if (len < 0.05) continue;
      // Each piece runs on a little so bends don't open up.
      const dx = (bx - ax) / len, dz = (bz - az) / len, e = h * 0.4, n = position.length / 3;
      position.push(ax - dx * e - dz * h, 0, az - dz * e + dx * h, ax - dx * e + dz * h, 0, az - dz * e - dx * h, bx + dx * e + dz * h, 0, bz + dz * e - dx * h, bx + dx * e - dz * h, 0, bz + dz * e + dx * h);
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  }
  return geometry({ position: [position, 3] }, index);
}

// The road being ridden, from a little before the start to a little past the finish.
export function routeGeometry(path) {
  const position = [], aRoad = [], index = [];
  for (let m = -60; m <= path.length + 160; m += 3) {
    const [x, z] = path.at(m), [dx, dz] = path.direction(m), n = position.length / 3;
    for (const u of [-ROAD_HALF, ROAD_HALF]) {
      position.push(x - dz * u, 0, z + dx * u);
      aRoad.push(u, m);
    }
    if (m > -60) index.push(n - 2, n - 1, n + 1, n - 2, n + 1, n);
  }
  return geometry({ position: [position, 3], aRoad: [aRoad, 2] }, index);
}

// Trees fill the gaps beside the route: often in parks, now and then on a street, never in a building.
export function treePlaces(path, from, to, { buildings, parks }) {
  const boxes = buildings.filter((b) => b.distance < 60).map(({ rings: [r] }) => {
    const xs = r.map((p) => p[0]), zs = r.map((p) => p[1]);
    return [Math.min(...xs) - 2.5, Math.max(...xs) + 2.5, Math.min(...zs) - 2.5, Math.max(...zs) + 2.5];
  });
  const out = [], turn = new Quaternion(), up = new Vector3(0, 1, 0);
  for (let m = Math.max(0, from); m < Math.min(path.length, to); m += 9) {
    for (const side of [-1, 1]) {
      const n = Math.abs(Math.sin(m * 3.77 + side * 11.1) * 9973.13) % 1;
      const [x0, z0] = path.at(m), [dx, dz] = path.direction(m), across = (8.6 + n * 9) * side;
      const x = x0 - dz * across, z = z0 + dx * across;
      const park = parks.some((rings) => insideRing(rings[0], x, z));
      if ((n * 31) % 1 > (park ? 0.85 : 0.3)) continue;
      if (boxes.some((b) => x > b[0] && x < b[1] && z > b[2] && z < b[3]) || path.distance(x, z, 7.5) < 7.5) continue;
      const size = 0.75 + ((n * 17) % 1) * 0.7;
      out.push(new Matrix4().compose(new Vector3(x, 0, z), turn.setFromAxisAngle(up, n * 6.28).clone(), new Vector3(size, size, size)));
    }
  }
  return out;
}
