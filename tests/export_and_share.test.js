import { test } from "node:test";
import assert from "node:assert/strict";
import { buildGPX, interpolatePoint } from "../src/export/gpx.js";
import { packSamples, unpackSamples } from "../src/account/records.js";
import { formatInvoiceStats, formatSplitRows, buildBarcodeBars, renderSticker, shareFileName, stickerText } from "../src/share/card.js";
import { buildSample, computeAvgHeartRate } from "../src/ride/useRide.js";

const tokyoRecord = {
  id: "tokyo-mock-01",
  routeId: "tokyo-shibuya-tower",
  name: "Shibuya → Tokyo Tower",
  city: "Tokyo",
  country: "Japan",
  day: 42,
  date: "2026-12-16T13:00:00.000Z",
  meters: 14200,
  seconds: 2292, // 38:12
  avgPower: 168,
  avgHeartRate: 142,
  avgCadence: 86,
  elevation: 184,
  maxGrade: 4.2,
  completed: true,
};

const tokyoRoute = [
  [35.6717, 139.6949], // Yoyogi Park
  [35.6595, 139.7004], // Shibuya
  [35.6627, 139.7314], // Roppongi
  [35.6586, 139.7454], // Tokyo Tower
];

const tokyoSplits = [
  { label: "YOYOGI → SHIBUYA", meters: 4600, seconds: 710, speedKmh: 23.4 },
  { label: "SHIBUYA → ROPPONGI", meters: 5100, seconds: 828, speedKmh: 22.1 },
  { label: "ROPPONGI → TOWER", meters: 4500, seconds: 754, speedKmh: 21.5 },
];

test("buildGPX emits valid GPX 1.1 XML with interpolated coordinates and HR extension", () => {
  const samples = [
    { t: 0, d: 0, s: 21.0, c: 82, p: 150, h: 132 },
    { t: 5, d: 35, s: 23.4, c: 88, p: 175, h: 142 },
    { t: 2292, d: 14200, s: 21.5, c: 84, p: 165, h: 149 },
  ];
  const xml = buildGPX({ record: tokyoRecord, routePoints: tokyoRoute, samples });
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('<gpx version="1.1" creator="Wanderlap"'));
  assert.ok(xml.includes("<name>Tokyo · Shibuya → Tokyo Tower</name>"));
  assert.ok(xml.includes("<type>cycling</type>"));
  assert.ok(xml.includes('lat="35.671700" lon="139.694900"'));
  assert.ok(xml.includes('lat="35.658600" lon="139.745400"'));
  assert.ok(xml.includes("<gpxtpx:hr>142</gpxtpx:hr>"));
  assert.ok(xml.includes("<gpxtpx:cad>88</gpxtpx:cad>"));
  assert.ok(xml.includes("<power>175</power>"));
  assert.equal((xml.match(/<trkpt /g) || []).length, 3);
});

test("buildGPX falls back to start/end points when samples are absent", () => {
  const xml = buildGPX({ record: tokyoRecord, routePoints: tokyoRoute, samples: [] });
  assert.equal((xml.match(/<trkpt /g) || []).length, 2);
  assert.ok(xml.includes("<gpxtpx:hr>142</gpxtpx:hr>"));
  const mid = interpolatePoint(tokyoRoute, 0);
  assert.deepEqual(mid, tokyoRoute[0]);
});

test("packSamples and unpackSamples preserve optional 6th heartRate field backward-compatibly", () => {
  const legacy = [{ t: 0, d: 0, s: 0, c: null, p: null }];
  assert.equal(packSamples(legacy), "0,0,0,,");
  assert.deepEqual(unpackSamples("0,0,0,,"), legacy);

  const withHr = [
    { t: 5, d: 31, s: 22.3, c: 86, p: 168, h: 142 },
    { t: 10, d: 62, s: 22.5, c: 87, p: 170 },
  ];
  const packed = packSamples(withHr);
  assert.equal(packed, "5,31,223,86,168,142;10,62,225,87,170");
  assert.deepEqual(unpackSamples(packed), withHr);
});

test("buildSample and computeAvgHeartRate capture optional FTMS heartRate cleanly", () => {
  const s1 = buildSample({ seconds: 5, meters: 31 }, { speed: 22.3, cadence: 86.2, power: 168.4, heartRate: 141.6 }, true);
  assert.deepEqual(s1, { t: 5, d: 31, s: 22.3, c: 86, p: 168, h: 142 });

  const s2 = buildSample({ seconds: 10, meters: 60 }, { speed: 20.1, cadence: 80, power: 150 }, true);
  assert.equal("h" in s2, false);

  const s3 = buildSample({ seconds: 15, meters: 90 }, { speed: 22.0, heartRate: 146 }, false);
  assert.equal(s3.s, 0);
  assert.equal(s3.h, undefined); // stale packets must not contribute to the average

  assert.equal(computeAvgHeartRate([s1, s2, s3]), 142);
  assert.equal(computeAvgHeartRate([s2]), null);
});

test("formatInvoiceStats returns 5 core cycling stats with graceful fallbacks", () => {
  const stats = formatInvoiceStats(tokyoRecord, "km");
  assert.equal(stats.length, 5);
  assert.deepEqual(
    stats.map((s) => `${s.label}:${s.value}${s.unit ? " " + s.unit : ""}`),
    [
      "DISTANCE:14.2 KM",
      "TIME:38:12",
      "AVG SPEED:22.3 KM/H",
      "POWER:168 W",
      "HEART RATE:142 BPM",
    ]
  );

  const sparse = formatInvoiceStats({ meters: 5000, seconds: 900 }, "km");
  assert.equal(sparse[3].value, "–");
  assert.equal(sparse[4].value, "–");
});

test("formatSplitRows formats explicit splits in km/h and derives fallbacks from samples", () => {
  const rows = formatSplitRows({ record: tokyoRecord, splits: tokyoSplits, units: "km" });
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], {
    index: "01",
    label: "YOYOGI → SHIBUYA",
    distanceText: "4.6 km",
    timeText: "11:50",
    speedText: "23.4 km/h",
  });
  assert.equal(rows[2].speedText, "21.5 km/h");

  const derived = formatSplitRows({
    record: tokyoRecord,
    samples: [
      { t: 0, d: 0 },
      { t: 700, d: 4800 },
      { t: 1500, d: 9600 },
      { t: 2292, d: 14200 },
    ],
    units: "km",
  });
  assert.equal(derived.length, 3);
  assert.ok(derived[0].speedText.endsWith("km/h"));
});

test("buildBarcodeBars is deterministic", () => {
  const a = buildBarcodeBars("tokyo-mock-01");
  const b = buildBarcodeBars("tokyo-mock-01");
  assert.deepEqual(a, b);
  assert.equal(a.length, 58);
});

test("stickerText keeps three stats and says when the ride was a demo", () => {
  const real = stickerText(tokyoRecord, "km");
  assert.equal(real.place, "Tokyo, Japan");
  assert.equal(real.tag, "DAY 42");
  assert.deepEqual(real.stats.map((s) => s.key), ["distance", "time", "speed"]);
  assert.equal(stickerText({ ...tokyoRecord, day: undefined, demo: true }).tag, "DEMO RIDE");
  assert.equal(stickerText(tokyoRecord, "mi").stats[0].unit, "MI");
  assert.equal(stickerText({ city: "Kyoto" }).name, "Kyoto Route");
});

test("renderSticker draws on a 1080×1920 canvas and never paints a background", async () => {
  const calls = [];
  const ctx = new Proxy({}, {
    get: (own, key) => own[key] ?? (key === "measureText" ? (t) => ({ width: String(t).length * 40 }) : (...args) => { calls.push([key, ...args]); }),
    set: (own, key, value) => { own[key] = value; return true; },
  });
  const before = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  try {
    const canvas = await renderSticker({ record: { ...tokyoRecord, name: "A very long route name that can not possibly fit on two lines of a sticker" }, points: tokyoRoute });
    assert.deepEqual([canvas.width, canvas.height], [1080, 1920]);
  } finally { globalThis.document = before; }
  assert.ok(!calls.some(([name]) => ["fillRect", "drawImage", "roundRect"].includes(name)));
  const text = calls.filter(([name]) => name === "fillText");
  for (const wanted of ["Tokyo, Japan", "14.2", "38:12", "WANDERLAP", "DAY 42"]) assert.ok(text.some(([, t]) => t === wanted), wanted);
  assert.equal(text.filter(([, t]) => String(t).endsWith("…")).length, 1);
  for (const [, , x, y] of text) assert.ok(x >= 0 && x <= 1080 && y > 250 && y < 1920 - 250, "outside the area story apps leave free");
});

test("the invoice and the sticker are saved under different names", () => {
  assert.equal(shareFileName(7), "wanderlap-day-7.png");
  assert.equal(shareFileName(7, "sticker"), "wanderlap-day-7-sticker.png");
  assert.equal(shareFileName(null), "wanderlap-demo.png");
  assert.equal(shareFileName(null, "sticker"), "wanderlap-demo-sticker.png");
});
