import { test } from "node:test";
import assert from "node:assert/strict";
import { checkpoint } from "../src/journey/checkpoints.js";
import { stamps, isNewStamp } from "../src/journey/passport.js";
import { reminderSlots, reminderText } from "../src/lib/reminders.js";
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

test("reminders: morning and evening, skipped once today is ridden", () => {
  const nine = new Date(2026, 11, 3, 9, 0); // after the morning slot
  const slots = reminderSlots(false, nine, 2);
  assert.deepEqual(slots.map((x) => [x.at.getDate(), x.at.getHours(), x.kind]), [[3, 21, "evening"], [4, 8, "morning"], [4, 21, "evening"]]);
  assert.deepEqual(reminderSlots(true, nine, 2).map((x) => [x.at.getDate(), x.kind]), [[4, "morning"], [4, "evening"]]);
  assert.equal(reminderSlots(false, new Date(2026, 11, 3, 6, 0), 1)[0].kind, "morning");
});

test("reminder words: route in the morning, streak at night", () => {
  const plan = { day: 8, streak: 6, city: "Rome", km: "3.1 km", routeName: "Ponte Garibaldi" };
  assert.equal(reminderText({ kind: "morning", today: true }, plan).title, "Day 8 is waiting");
  assert.equal(reminderText({ kind: "evening", today: true }, plan).title, "Your 6-day streak ends at midnight");
  assert.equal(reminderText({ kind: "evening", today: true }, { ...plan, streak: 0 }).title, "Day 8 is still waiting");
  assert.equal(reminderText({ kind: "evening", today: false }, plan).title, "Don’t lose your streak");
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
