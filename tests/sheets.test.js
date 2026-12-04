import { test } from "node:test";
import assert from "node:assert/strict";
import { rideToRow, rowToRide, packSamples, unpackSamples, journeyToKV, kvToJourney, profileToKV, kvToSettings, mergeJourney, RIDE_HEADER, hms, seconds } from "../src/account/records.js";
import { newJourney } from "../src/journey/journey.js";

const ride = { id: "r1", routeId: "s01-rome-1", name: "Ponte Garibaldi", city: "Rome", country: "Italy", start: [41.89, 12.47], date: "2026-12-03T18:30:00.000Z", on: "2026-12-03", day: 4,
  meters: 2742, seconds: 498, peakSpeed: 31.24, avgCadence: 82, avgPower: 151, energy: 96, completed: true, landmarks: [{ name: "Ponte Sisto", kind: "Bridge" }, { name: "Isola Tiberina", kind: "Island" }] };

test("ride rows are readable and round-trip", () => {
  const row = rideToRow(ride);
  assert.equal(row.length, RIDE_HEADER.length);
  assert.equal(row[6], 2.742);
  assert.equal(row[7], "00:08:18");
  assert.equal(row[13], "Yes");
  assert.equal(row[17], "Ponte Sisto (Bridge); Isola Tiberina (Island)");
  const back = rowToRide(row);
  for (const k of ["id", "routeId", "name", "city", "country", "on", "day", "meters", "seconds", "avgCadence", "avgPower", "energy", "completed", "date"]) assert.deepEqual(back[k], ride[k], k);
  assert.deepEqual(back.start, ride.start);
  assert.deepEqual(back.landmarks, ride.landmarks);
});

test("rows with blank cells still parse (Sheets drops trailing blanks)", () => {
  const r = rowToRide(["r2", "2026-12-01", 1, "X", "Lima", "Peru", 3.1, "00:10:00", 18.6, "", "", "", 25, "No", "s01-lima-1"]);
  assert.equal(r.completed, false);
  assert.equal(r.avgCadence, null);
  assert.equal(r.start, null);
  assert.deepEqual(r.landmarks, []);
  assert.equal(rowToRide([]), null);
});

test("samples pack into one cell and back", () => {
  const s = [{ t: 0, d: 0, s: 0, c: null, p: null }, { t: 5, d: 31, s: 22.4, c: 78, p: 140 }];
  const packed = packSamples(s);
  assert.equal(packed, "0,0,0,,;5,31,224,78,140");
  assert.deepEqual(unpackSamples(packed), s);
  // A 2-hour ride stays well inside Google Sheets' 50,000-character cell limit.
  const long = Array.from({ length: 1440 }, (_, i) => ({ t: i * 5, d: i * 40, s: 28.8, c: 90, p: 210 }));
  assert.ok(packSamples(long).length < 50000);
  assert.equal(hms(3725), "01:02:05");
  assert.equal(seconds("01:02:05"), 3725);
});

test("journey and profile key/value tabs round-trip", () => {
  const j = { ...newJourney("2026-11-26"), day: 8, lastCompletedOn: "2026-12-03", assignment: { day: 8, routeId: "s01-x", assignedOn: "2026-12-04" }, ridden: ["a", "b"],
    settings: { units: "mi", keepAwake: false, buildings: true, reminder: true, reminderTime: "07:30", weight: 72.5 }, account: { name: "Ayush", email: "a@example.com" } };
  const back = kvToJourney(journeyToKV(j));
  assert.deepEqual(back, { startedOn: "2026-11-26", day: 8, lastCompletedOn: "2026-12-03", assignment: { routeId: "s01-x", day: 8, assignedOn: "2026-12-04" }, ridden: ["a", "b"] });
  assert.deepEqual(kvToSettings(profileToKV(j)), { units: "mi", keepAwake: false, buildings: true, reminder: true, reminderTime: "07:30", weight: 72.5 });
  assert.equal(kvToJourney([]), null);
});

test("first sign-in on a new phone restores the sheet", () => {
  const local = newJourney("2026-12-04");
  const remote = { rides: [ride], journey: { startedOn: "2026-11-26", day: 5, lastCompletedOn: "2026-12-03", assignment: null, ridden: ["s01-rome-1"] }, settings: { units: "mi" } };
  const m = mergeJourney(local, remote);
  assert.equal(m.day, 5);
  assert.equal(m.startedOn, "2026-11-26");
  assert.equal(m.rides.length, 1);
  assert.equal(m.settings.units, "mi");
});

test("merging keeps the phone's progress when it is further along", () => {
  const local = { ...newJourney("2026-11-26"), day: 9, rides: [{ ...ride, id: "local", date: "2026-12-04T10:00:00Z" }] };
  const m = mergeJourney(local, { rides: [ride, { ...ride, id: "local" }], journey: { startedOn: "2026-11-26", day: 5, ridden: [] }, settings: { units: "mi" } });
  assert.equal(m.day, 9);
  assert.deepEqual(m.rides.map((r) => r.id), ["local", "r1"]);
  assert.equal(m.settings.units, "km");
});
