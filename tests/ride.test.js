import test from "node:test";
import assert from "node:assert/strict";
import {
  parseFTMS,
  emptyRide,
  baseline,
  advanceRide,
  routePosition,
  routeLength,
} from "../src/ride/ride.js";

test("FTMS parses speed, cadence, 24-bit distance and signed power", () => {
  const bytes = new Uint8Array([
    0x54, 0, 0xc4, 0x09, 0xb4, 0, 0x56, 0x34, 0x12, 0xf6, 0xff,
  ]);
  assert.deepEqual(parseFTMS(new DataView(bytes.buffer)), {
    speed: 25,
    cadence: 90,
    distance: 0x123456,
    power: -10,
  });
});
test("optional flags keep offsets aligned and absent values are not invented", () => {
  assert.deepEqual(parseFTMS(new DataView(new Uint8Array([1, 0]).buffer)), {});
  assert.throws(
    () => parseFTMS(new DataView(new Uint8Array([0, 0, 1]).buffer)),
    RangeError
  );
});
test("distance baseline uses metres and counts only new distance", () => {
  const ride = baseline(emptyRide(), { distance: 12340 });
  const data = {
    distance: 12350,
    speed: 20,
    speedAt: 10000,
    receivedAt: 10000,
  };
  const next = advanceRide(ride, data, 1, 10000);
  assert.equal(next.meters, 10);
  assert.equal(advanceRide(next, data, 1, 11000).meters, 10);
});
test("resume excludes distance covered during pause", () => {
  const ride = baseline({ ...emptyRide(), meters: 30 }, { distance: 1000 });
  const next = advanceRide(
    ride,
    { distance: 1005, receivedAt: 10000 },
    1,
    10000
  );
  assert.equal(next.meters, 35);
});
test("stale data and background gaps do not advance rides", () => {
  const ride = emptyRide();
  assert.equal(advanceRide(ride, { speed: 30, receivedAt: 1 }, 1, 10000), ride);
  assert.equal(
    advanceRide(ride, { speed: 30, receivedAt: 10000 }, 10, 10000),
    ride
  );
});
test("speed-only devices integrate distance; stale speed is not integrated", () => {
  assert.equal(
    advanceRide(
      emptyRide(),
      { speed: 36, speedAt: 10000, receivedAt: 10000 },
      1,
      10000
    ).meters,
    10
  );
  assert.equal(
    advanceRide(
      emptyRide(),
      { speed: 36, speedAt: 1, receivedAt: 10000 },
      1,
      10000
    ).meters,
    0
  );
});
test("counter resets and implausible jumps rebase without awarding distance", () => {
  const ride = baseline(emptyRide(), { distance: 1000 });
  const next = advanceRide(ride, { distance: 0, receivedAt: 10000 }, 1, 10000);
  assert.equal(next.meters, 0);
  assert.equal(next.previousDistance, 0);
  assert.equal(
    advanceRide(next, { distance: 1000, receivedAt: 11000 }, 1, 11000).meters,
    0
  );
});
test("route interpolation starts, advances and clamps at the finish", () => {
  const points = [
    [0, 0],
    [0, 0.01],
    [0.01, 0.01],
  ];
  assert.deepEqual(routePosition(points, 0).position, points[0]);
  const length = routeLength(points);
  assert.deepEqual(routePosition(points, length + 100).position, points.at(-1));
  assert.ok(
    Math.abs(routePosition(points, length / 4).position[1] - 0.005) < 0.00001
  );
});
