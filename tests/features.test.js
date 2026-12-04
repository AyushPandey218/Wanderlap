import { test } from "node:test";
import assert from "node:assert/strict";
import { checkpoint } from "../src/journey/checkpoints.js";
import { stamps, isNewStamp } from "../src/journey/passport.js";
import { nextTimes } from "../src/lib/reminders.js";
import { describe } from "../src/journey/weather.js";
import { pickLandmarks } from "../src/journey/landmarks.js";

test("checkpoints: milestones and stage ends", () => {
  assert.equal(checkpoint(7).title, "One week in");
  assert.equal(checkpoint(14).title, "Stage 1 complete");
  assert.equal(checkpoint(365).title, "Journey complete");
  assert.equal(checkpoint(8), null);
});

test("passport: one stamp per country, oldest ride wins, unfinished rides ignored", () => {
  const ride = (day, country, extra = {}) => ({ day, country, city: "C" + day, on: `2026-01-${String(day).padStart(2, "0")}`, completed: true, ...extra });
  const j = { rides: [ride(3, "France"), ride(2, "Japan", { completed: false }), ride(2, "France"), ride(1, "Japan")] };
  const s = stamps(j);
  assert.deepEqual(s.map((x) => [x.country, x.day]), [["Japan", 1], ["France", 2]]);
  assert.equal(isNewStamp(j, j.rides[0]), false);
  assert.equal(isNewStamp({ rides: [ride(4, "Peru"), ...j.rides] }, ride(4, "Peru")), true);
});

test("reminders: today if still ahead, tomorrow once ridden", () => {
  const now = new Date(2026, 11, 3, 9, 0);
  assert.equal(nextTimes("19:00", false, now, 2)[0].getDate(), 3);
  assert.equal(nextTimes("19:00", true, now, 2)[0].getDate(), 4);
  assert.equal(nextTimes("08:00", false, now, 2)[0].getDate(), 4);
});

test("weather codes", () => {
  assert.equal(describe(0, true).label, "Clear");
  assert.equal(describe(63, true).label, "Rain");
  assert.equal(describe(95, false).label, "Thunderstorm");
});

test("landmarks: spaced and capped", () => {
  const c = Array.from({ length: 30 }, (_, i) => ({ title: `St Mary Church ${i}`, desc: "church in town", pos: [0, 0], d: 20, at: i * 100 + 200 }));
  const out = pickLandmarks(c);
  assert.ok(out.length <= 8);
  for (let i = 1; i < out.length; i++) assert.ok(out[i].at - out[i - 1].at >= 350);
});
