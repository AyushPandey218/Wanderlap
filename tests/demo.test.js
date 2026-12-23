import { test } from "node:test";
import assert from "node:assert/strict";
import { demoReading, demoTimeScale, fastForward, MAX_TIME_SCALE } from "../src/bike/demoBike.js";
import { advanceRide, advanceScaled, emptyRide } from "../src/ride/ride.js";
import { formatSplitRows } from "../src/share/card.js";
import { packSamples, unpackSamples } from "../src/account/records.js";
import { assign, drawRoute, newJourney, recordRide } from "../src/journey/journey.js";
import { buildGPX } from "../src/export/gpx.js";

test("demo readings are repeatable, start from rest and stay in a believable range", () => {
  assert.deepEqual(demoReading(120), demoReading(120));
  assert.equal(demoReading(0).speed, 0);
  for (let t = 20; t < 4000; t += 7) {
    const r = demoReading(t);
    assert.ok(r.speed > 18 && r.speed < 34, `speed ${r.speed} at ${t}`);
    assert.ok(r.cadence > 70 && r.cadence < 100);
    assert.ok(r.power > 80 && r.power < 220);
    assert.ok(r.heartRate >= 60 && r.heartRate <= 190);
  }
});

test("express pace fits a Stage 1 route in under a minute and is capped for long routes", () => {
  const scale = demoTimeScale(3000);
  assert.ok(3000 / (26 / 3.6) / scale < 60);
  assert.equal(demoTimeScale(30000), MAX_TIME_SCALE);
  assert.equal(demoTimeScale(3000, "real"), 1);
  assert.equal(demoTimeScale(undefined), 1);
});

test("scaled ride time covers more ground at the same speed; scale 1 is the normal ride", () => {
  const data = { speed: 36, speedAt: 1000, receivedAt: 1000 };
  assert.deepEqual(advanceScaled(emptyRide(), data, 0.25, 1000, 1), advanceRide(emptyRide(), data, 0.25, 1000));
  assert.deepEqual(advanceScaled(emptyRide(), data, 0.25, 1000), advanceRide(emptyRide(), data, 0.25, 1000));
  const fast = advanceScaled(emptyRide(), data, 1, 1000, 8);
  assert.ok(Math.abs(fast.seconds - 8) < 1e-9 && Math.abs(fast.meters - 80) < 1e-9);
  assert.equal(advanceScaled(emptyRide(), data, 6, 1000, 8).meters, 0, "a background gap still doesn't count");
});

test("skipping to the finish completes the route with usable samples", () => {
  const { ride, samples, sums } = fastForward({ ...emptyRide(), meters: 400, seconds: 60 }, 3000);
  assert.equal(ride.meters, 3000);
  const kmh = ((ride.meters - 400) / (ride.seconds - 60)) * 3.6;
  assert.ok(kmh > 20 && kmh < 32, `average ${kmh}`);
  assert.ok(samples.length > 20 && samples.every((s, i) => !i || s.d > samples[i - 1].d));
  assert.ok(sums.power / sums.samples > 100);
  assert.equal(formatSplitRows({ record: { ...ride }, samples }).length, 3);
  assert.equal(unpackSamples(packSamples(samples)).length, samples.length);
  assert.equal(fastForward(emptyRide(), 3000).ride.meters, 3000, "works from the very start");
});

test("demo rides leave the journey untouched and are labelled in the GPX", () => {
  const pool = [{ id: "a" }, { id: "b" }];
  const j = assign(newJourney("2026-01-01"), pool, "2026-01-01", () => 0);
  const ride = { id: "x", routeId: "a", completed: true, meters: 3000, seconds: 400, on: "2026-01-01" };
  assert.equal(recordRide(j, { ...ride, demo: true }, "2026-01-01"), j);
  assert.equal(recordRide(j, ride, "2026-01-01").day, 2);

  const record = { ...ride, demo: true, name: "Lake Street", city: "Perth", date: "2026-01-01T10:00:00.000Z" };
  const xml = buildGPX({ record, routePoints: [[0, 0], [0, 0.03]] });
  assert.ok(xml.includes("<name>Demo · Perth · Lake Street</name>"));
  assert.ok(xml.includes("Simulated ride"));
  assert.ok(!buildGPX({ record: { ...record, demo: undefined }, routePoints: [[0, 0], [0, 0.03]] }).includes("Demo"));
});

test("a demo route is drawn at random from the pool, avoiding ridden ones", () => {
  const pool = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.deepEqual([0, 0.5, 0.99].map((r) => drawRoute(pool, [], () => r).id), ["a", "b", "c"]);
  assert.deepEqual([0, 0.99].map((r) => drawRoute(pool, ["a"], () => r).id), ["b", "c"]);
  assert.equal(drawRoute(pool, ["a", "b", "c"], () => 0).id, "a");
});
