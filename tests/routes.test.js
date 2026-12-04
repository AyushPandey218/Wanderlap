import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { decode } from "../src/lib/polyline.js";
import { haversine, routePosition } from "../src/ride/ride.js";
import { navigationAt } from "../src/ride/navigation.js";
import { stageTarget, STAGE_COUNT, DAYS_PER_STAGE } from "../src/journey/stages.js";
import { routeTitle } from "../src/journey/naming.js";

const dir = new URL("../src/data/routes/", import.meta.url);
const files = readdirSync(dir).filter((f) => /^stage-\d\d\.json$/.test(f)).sort();
const prepare = (r) => {
  const points = decode(r.line);
  let length = 0;
  for (let i = 1; i < points.length; i++) length += haversine(points[i - 1], points[i]);
  return { ...r, points, length };
};

test("every stage has a pool big enough for 14 days without repeats", () => {
  assert.equal(files.length, STAGE_COUNT);
  for (const f of files) assert.ok(JSON.parse(readFileSync(new URL(f, dir))).length >= DAYS_PER_STAGE, f);
});

test("routes match their stage distance and have one start and finish", () => {
  const ids = new Set();
  for (const f of files) {
    const stage = Number(f.slice(6, 8));
    for (const raw of JSON.parse(readFileSync(new URL(f, dir)))) {
      assert.ok(!ids.has(raw.id), `duplicate ${raw.id}`);
      ids.add(raw.id);
      const r = prepare(raw);
      const target = stageTarget(stage);
      assert.ok(r.length > target * 0.8 && r.length < target * 1.15, `${r.id} ${r.length} vs ${target}`);
      assert.equal(r.maneuvers[0].type, "depart", r.id);
      assert.equal(r.maneuvers.at(-1).type, "arrive", r.id);
      for (let i = 1; i < r.maneuvers.length; i++) assert.ok(r.maneuvers[i].at >= r.maneuvers[i - 1].at, r.id);
      assert.ok(Math.abs(r.maneuvers.at(-1).at - r.length) < Math.max(5, r.length * 0.005), `${r.id} arrive at ${r.maneuvers.at(-1).at} of ${r.length}`);
      assert.ok(r.name && r.city && r.country, r.id);
    }
  }
});

test("navigation counts down to the next turn and ends at the finish", () => {
  const raw = JSON.parse(readFileSync(new URL(files[0], dir)))[0];
  const r = prepare(raw);
  const turn = r.maneuvers[1];
  const before = navigationAt(r, Math.max(0, turn.at - 30));
  assert.equal(before.upcoming.at, turn.at);
  assert.ok(Math.abs(before.turnDistance - Math.min(30, turn.at)) < 0.01);
  assert.ok(navigationAt(r, turn.at + 1).upcoming.at > turn.at);
  const end = navigationAt(r, r.length);
  assert.equal(end.remaining, 0);
  assert.equal(end.upcoming.type, "arrive");
  assert.deepEqual(routePosition(r.points, r.length + 50).position, r.points.at(-1));
});

test("titles prefer readable Latin street names", () => {
  const m = [{ at: 0, name: "谷町筋" }, { at: 100, name: "Midosuji" }, { at: 300, name: "" }];
  assert.deepEqual(routeTitle(m, 2000, "Osaka"), { name: "Midosuji", localName: undefined });
  assert.deepEqual(routeTitle([{ at: 0, name: "谷町筋" }], 2000, "Osaka"), { name: "Osaka ride", localName: "谷町筋" });
});
