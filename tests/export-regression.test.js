import test from "node:test";
import assert from "node:assert/strict";

import { hasHeartRate } from "../src/ride/useRide.js";
import { buildGPX } from "../src/export/gpx.js";
import { rideToRow, rowToRide, RIDE_HEADER, packSamples, unpackSamples } from "../src/account/records.js";
import { readFileSync } from "node:fs";
import { decode } from "../src/lib/polyline.js";
import { routeLength } from "../src/ride/ride.js";
const route = JSON.parse(readFileSync(new URL("../src/data/routes/stage-01.json", import.meta.url)))[0];
const points = decode(route.line);
const length = routeLength(points);
const ride = { id: "r1", date: "2026-12-19T12:00:00Z", seconds: 600, meters: length, avgHeartRate: 130,
  samples: Array.from({length:121}, (_,i) => ({t:i*5,d:length*i/120,h:130})) };
test("Heart rate survives sample packing", () => {
  assert.equal(unpackSamples(packSamples(ride.samples))[10].h,130);
});
test("GPX ends at recorded finish and starts ten minutes earlier", () => {
  const xml = buildGPX({record:ride,routePoints:points,samples:ride.samples});
  const times = [...xml.matchAll(/<time>(.*?)<\/time>/g)].map(m=>Date.parse(m[1]));
  assert.equal(times.length,122);
  assert.equal(times.at(-1),Date.parse(ride.date));
  assert.equal(times[1],Date.parse(ride.date)-600000);
  assert.equal((xml.match(/<gpxtpx:hr>/g)||[]).length,121);
});
test("heart rate expires independently of ongoing speed updates", () => {
  const data={receivedAt:9999,heartRateAt:6000,heartRate:146};
  assert.equal(hasHeartRate(data,9999),true);
  assert.equal(hasHeartRate(data,10000),false);
});
test("ride summary keeps bpm in column T and reads legacy rows",()=>{
  const row=rideToRow(ride);
  assert.equal(row.length,RIDE_HEADER.length);
  assert.equal(rowToRide(row).avgHeartRate,130);
  assert.equal(rowToRide(row.slice(0,19)).avgHeartRate,null);
});
