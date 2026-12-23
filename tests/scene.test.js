import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createPath, createTracker, headingAt, turnTowards } from "../src/scene/path.js";
import { blocksRoute, decodeTile, insideRing, madeUpBlocks, tileAt, tileX, tileY, tilesAlong } from "../src/scene/tiles.js";
import { decode } from "../src/lib/polyline.js";
import { haversine } from "../src/ride/ride.js";

const near = (a, b, tolerance, message) => assert.ok(Math.abs(a - b) <= tolerance, message || `${a} is not within ${tolerance} of ${b}`);
const north = (m) => [35 + m / 111194.93, 135]; // m metres north of a corner in Japan
const east = (m, from = 1000) => [north(from)[0], 135 + m / (111194.93 * Math.cos((35 * Math.PI) / 180))];
const straight = createPath([north(0), north(1000)]);
const corner = createPath([north(0), north(1000), east(500)]);
const square = (x, z, half) => [[x - half, z - half], [x + half, z - half], [x + half, z + half], [x - half, z + half]];

test("path: metres along it match the ride's, north is -z and east is +x", () => {
  near(straight.length, 1000, 0.5);
  const [x, z] = straight.at(400);
  near(x, 0, 0.01);
  near(z, -400, 0.5);
  const [ex, ez] = corner.at(1300);
  near(ex, 300, 1);
  near(ez, -1000, 1);
  const [dx, dz] = corner.direction(1300);
  near(dx, 1, 0.01);
  near(dz, 0, 0.01);
});

test("path: a place survives the trip into the scene and back", () => {
  const [lat, lng] = straight.unproject(...straight.project(35.004, 135.006));
  near(lat, 35.004, 1e-9);
  near(lng, 135.006, 1e-9);
});

test("path: corners are rounded, repeated points don't break it, both ends carry on", () => {
  let previous = corner.direction(960);
  for (let m = 962; m < 1040; m += 2) {
    const d = corner.direction(m);
    assert.ok(d[0] * previous[0] + d[1] * previous[1] > 0.85, `direction jumps at ${m} m`);
    previous = d;
  }
  const doubled = createPath([north(0), north(0), north(500), north(500), north(1000)]);
  near(doubled.length, 1000, 0.5);
  assert.ok(doubled.at(500).every(Number.isFinite));
  near(straight.at(1050)[1], -1050, 1);
  near(straight.at(-50)[1], 50, 1);
});

test("camera: on every shipped route the heading is a number, also on hairpins", () => {
  const dir = new URL("../src/data/routes/", import.meta.url);
  for (const file of readdirSync(dir)) {
    const raw = JSON.parse(readFileSync(new URL(file, dir)))[0], points = decode(raw.line), path = createPath(points);
    let length = 0;
    for (let i = 1; i < points.length; i++) length += haversine(points[i - 1], points[i]);
    near(path.length, length, 1, `${raw.id}: ${path.length} m instead of ${length} m`);
    for (let m = 0; m <= path.length; m += 40) assert.ok(Number.isFinite(headingAt(path, m)), `${raw.id} at ${m} m`);
  }
  const there = createPath([north(0), north(300), north(10)]);
  assert.ok(Number.isFinite(headingAt(there, 300)));
});

test("camera: turns the short way round", () => {
  near(turnTowards(3, -3, 1), 2 * Math.PI - 3, 1e-9);
  near(turnTowards(0, 1, 0.5), 0.5, 1e-9);
});

test("tracker: stepped distances become steady motion that never runs away", () => {
  const t = createTracker(0);
  let meters = 0, last = 0;
  for (let frame = 1; frame <= 600; frame++) {
    if (frame % 15 === 0) meters += 2; // 8 m/s, reported four times a second
    const p = t.update(meters, 1 / 60);
    assert.ok(p >= last - 1e-9, "moves backwards");
    assert.ok(p - last < 0.5, "jumps");
    last = p;
  }
  near(last, meters, 3);
  for (let i = 0; i < 300; i++) t.update(meters, 1 / 60);
  near(t.position, meters, 0.1);
  t.update(meters + 1500, 1 / 60);
  assert.equal(t.position, meters + 1500);
});

test("tiles: only those around the stretch ahead are asked for", () => {
  assert.equal(Math.floor(tileX(0)), 8192);
  assert.equal(Math.floor(tileY(0)), 8192);
  const long = createPath([north(0), north(30000)]);
  const some = tilesAlong(long, 0, 900), all = tilesAlong(long, 0, 30000);
  assert.ok(some.includes(tileAt(long, 0, 0)));
  assert.ok(some.length <= 6 && all.length > some.length, `${some.length} of ${all.length}`);
  assert.equal(new Set(all).size, all.length);
});

test("buildings: one standing on the route is left out, one beside it stays", () => {
  assert.ok(insideRing(square(0, 0, 5), 1, 1));
  assert.ok(!insideRing(square(0, 0, 5), 6, 1));
  assert.ok(blocksRoute(straight, square(0, -500, 10)));
  assert.ok(blocksRoute(straight, square(11, -500, 10)), "its wall is 1 m from the rider");
  assert.ok(!blocksRoute(straight, square(20, -500, 10)));
});

test("stand-in street: the same every time, on both sides, never on the road", () => {
  const { buildings } = madeUpBlocks(corner, 0, 900);
  assert.deepEqual(madeUpBlocks(corner, 0, 900).buildings, buildings);
  assert.ok(buildings.length > 40);
  assert.ok(buildings.some((b) => b.rings[0][0][0] < 0) && buildings.some((b) => b.rings[0][0][0] > 0));
  for (const b of buildings) assert.ok(!blocksRoute(corner, b.rings[0], 6));
});

// A tiny vector tile written by hand: one layer, one polygon feature.
const varint = (n) => { const out = []; while (n > 127) { out.push((n & 127) | 128); n = Math.floor(n / 128); } return [...out, n]; };
const field = (tag, bytes) => [...varint(tag * 8 + 2), ...varint(bytes.length), ...bytes];
const number = (tag, n) => [...varint(tag * 8), ...varint(n)];
const text = (s) => [...new TextEncoder().encode(s)];
const zigzag = (n) => (n < 0 ? -n * 2 - 1 : n * 2);
function buildingTile(squares) {
  const features = squares.flatMap(([x, y, size, height]) => {
    const geometry = [9, zigzag(x), zigzag(y), 26, zigzag(size), 0, 0, zigzag(size), zigzag(-size), 0, 15].flatMap(varint);
    return [{ geometry, height }];
  });
  return new Uint8Array(field(3, [
    ...field(1, text("building")),
    ...features.flatMap((f, i) => field(2, [...field(2, [0, i]), ...number(3, 3), ...field(4, f.geometry)])),
    ...field(3, text("render_height")),
    ...features.flatMap((f) => field(4, number(5, f.height))),
    ...number(5, 4096), ...number(15, 2),
  ]));
}

test("tiles: buildings beside the route are read with their height, the rest is dropped", () => {
  const key = tileAt(straight, 0, -500), [tx, ty] = key.split("/").map(Number);
  const unit = (x, z) => { const [lat, lng] = straight.unproject(x, z); return [Math.round((tileX(lng) - tx) * 4096), Math.round((tileY(lat) - ty) * 4096)]; };
  const beside = unit(30, -500), on = unit(-10, -500), far = unit(700, -500);
  const { buildings, roads } = decodeTile(buildingTile([[...beside, 40, 25], [...on, 40, 12], [...far, 40, 12]]), key, straight);
  assert.equal(buildings.length, 1);
  assert.equal(buildings[0].height, 25);
  near(buildings[0].rings[0][0][0], 30, 1);
  near(buildings[0].rings[0][0][1], -500, 1);
  assert.equal(buildings[0].rings[0].length, 4);
  assert.deepEqual(roads, []);
});
