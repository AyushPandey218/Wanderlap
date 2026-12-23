import test from "node:test";
import assert from "node:assert/strict";
import { newJourney, assign, recordRide, drawPool, todayStatus, streak, longestStreak, totals, week } from "../src/journey/journey.js";
import * as journeyRules from "../src/journey/journey.js";
import { stageForDay, stageTarget, stageDays, STAGES } from "../src/journey/stages.js";
import { encode, decode } from "../src/lib/polyline.js";

const pool = [{ id: "a" }, { id: "b" }, { id: "c" }];
const ride = (over) => ({ id: Math.random().toString(36), routeId: "a", meters: 3000, seconds: 600, completed: true, on: "2026-12-03", country: "Japan", city: "Kyoto", ...over });

test("stages: 26 stages cover 365 days, 3 km up to 30 km", () => {
  assert.equal(STAGES.length, 26);
  assert.equal(stageForDay(1), 1);
  assert.equal(stageForDay(14), 1);
  assert.equal(stageForDay(15), 2);
  assert.equal(stageForDay(365), 26);
  assert.deepEqual(stageDays(26), { first: 351, last: 365 });
  assert.equal(stageTarget(1), 3000);
  assert.equal(stageTarget(26), 30000);
  for (let s = 2; s <= 26; s++) assert.ok(stageTarget(s) > stageTarget(s - 1));
});

test("a new journey starts at the rider's own Day 1", () => {
  const j = newJourney("2026-12-03");
  assert.equal(j.day, 1);
  assert.equal(todayStatus(j, "2026-12-03").kind, "ride");
});

test("assignment is random from the pool and sticks until finished", () => {
  let j = assign(newJourney("2026-12-03"), pool, "2026-12-03", () => 0.5);
  assert.equal(j.assignment.routeId, "b");
  const again = assign(j, pool, "2026-12-03", () => 0);
  assert.equal(again.assignment.routeId, "b", "reopening the app never rerolls");
  const nextDay = assign(j, pool, "2026-12-04", () => 0);
  assert.equal(nextDay.assignment.routeId, "b", "an unfinished day carries over");
});

test("only a completed ride on the assigned route advances the day", () => {
  let j = assign(newJourney("2026-12-03"), pool, "2026-12-03", () => 0);
  j = recordRide(j, ride({ completed: false }), "2026-12-03");
  assert.equal(j.day, 1);
  j = recordRide(j, ride({ routeId: "other" }), "2026-12-03");
  assert.equal(j.day, 1);
  j = recordRide(j, ride(), "2026-12-03");
  assert.equal(j.day, 2);
  assert.deepEqual(j.ridden, ["a"]);
  assert.equal(j.rides.length, 3);
});

test("only one new day unlocks per calendar day", () => {
  let j = assign(newJourney("2026-12-03"), pool, "2026-12-03", () => 0);
  j = recordRide(j, ride(), "2026-12-03");
  assert.equal(todayStatus(j, "2026-12-03").kind, "done");
  assert.equal(assign(j, pool, "2026-12-03").assignment, null);
  const next = assign(j, pool, "2026-12-04", () => 0);
  assert.equal(next.assignment.day, 2);
  assert.notEqual(next.assignment.routeId, "a", "ridden routes are not repeated");
});

test("streaks count consecutive calendar days", () => {
  const j = { ...newJourney(), rides: [ride({ on: "2026-12-01" }), ride({ on: "2026-12-02" }), ride({ on: "2026-12-03" }), ride({ on: "2026-11-28" })] };
  assert.equal(streak(j, "2026-12-03"), 3);
  assert.equal(streak(j, "2026-12-04"), 3);
  assert.equal(streak(j, "2026-12-05"), 0);
  assert.equal(longestStreak(j), 3);
});

test("totals and week count every ride, days only when completed", () => {
  const j = { ...newJourney(), rides: [ride({ meters: 1000 }), ride({ meters: 2000, completed: false, on: "2026-12-01" })] };
  assert.equal(totals(j).meters, 3000);
  assert.equal(totals(j).daysDone, 1);
  const w = week(j, "2026-12-03");
  assert.equal(w.length, 7);
  assert.equal(w[0].key, "2026-11-30");
  assert.equal(w[3].meters, 1000);
  assert.ok(w[3].today);
  assert.equal(w[1].meters, 2000);
});

test("polyline round-trips", () => {
  const pts = [[35.0116, 135.7681], [35.0121, 135.769], [34.9, 135.5]];
  assert.deepEqual(decode(encode(pts)), pts);
});

test("the daily route is only ever the random draw from the stage's pool", () => {
  const on = "2026-12-03";
  assert.deepEqual([0, 0.5, 0.99].map((r) => assign(newJourney(on), pool, on, () => r).assignment.routeId), ["a", "b", "c"]);
  const j = assign(newJourney(on), pool, on, () => 0.5);
  assert.equal(assign(j, pool, on, () => 0).assignment.routeId, "b", "reopening the app never draws again");
  assert.equal(recordRide(j, ride({ routeId: "c" }), on).day, 1, "riding another route doesn't count for the day");
  const next = recordRide(j, ride({ routeId: "b" }), on);
  assert.equal(next.day, 2);
  assert.notEqual(assign(next, pool, "2026-12-04", () => 0.5).assignment.routeId, "b", "a ridden route isn't drawn again");
});

test("nothing in the journey lets a rider pick a route", () => {
  const on = "2026-12-03";
  assert.ok(!Object.keys(journeyRules).some((name) => /pick|choice|choose/i.test(name)));
  assert.ok(!("routePick" in newJourney(on)));
  // A choice saved by an earlier build of this branch is ignored.
  const saved = { ...assign(newJourney(on), pool, on, () => 0.5), routePick: { day: 1, kind: "ride", routeId: "c" } };
  assert.equal(recordRide(saved, ride({ routeId: "c" }), on).day, 1);
  assert.equal(recordRide(saved, ride({ routeId: "b" }), on).day, 2);
});

test("the draw leaves out ridden routes until every route has been ridden", () => {
  assert.deepEqual(drawPool(pool, ["a"]).map((r) => r.id), ["b", "c"]);
  assert.equal(drawPool(pool, ["a", "b", "c"]).length, 3);
});
