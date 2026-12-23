import { test } from "node:test";
import assert from "node:assert/strict";
import { createAmbience, dropLoop, mixFor, noiseLoop } from "../src/audio/ambience.js";
import { resolveSky, skyForCode } from "../src/journey/sky.js";

// Small repeatable random source.
const seeded = (s = 1) => () => (s = (s * 16807) % 2147483647) / 2147483647;

test("sky follows the city's weather unless the rider set one", () => {
  assert.deepEqual([0, 3, 53, 63, 81, 73, 95].map(skyForCode), ["clear", "cloudy", "drizzle", "rain", "rain", "snow", "storm"]);
  assert.equal(resolveSky("live", { code: 63 }), "rain");
  assert.equal(resolveSky("live", null), "clear", "no weather yet, or offline");
  assert.equal(resolveSky("rain", { code: 0 }), "rain");
});

test("mix: rain is only heard in wet weather and speed adds road and wind", () => {
  assert.equal(mixFor("clear", 0).rain, 0);
  assert.equal(mixFor("snow", 30).drops, 0);
  assert.ok(mixFor("storm").rain > mixFor("rain").rain && mixFor("rain").rain > mixFor("drizzle").rain);
  assert.equal(mixFor("rain", 0).road, 0);
  assert.ok(mixFor("rain", 30).road > mixFor("clear", 30).road);
  assert.ok(mixFor("rain", 40).wind > mixFor("rain", 10).wind);
  assert.deepEqual(mixFor("unknown", 0), mixFor("clear", 0));
});

test("generated loops are audible, never clip and join without a click", () => {
  for (const make of [noiseLoop, (r, s, rnd) => dropLoop(r, s, 26, rnd)]) {
    const d = make(8000, 2, seeded(7));
    assert.equal(d.length, 16000);
    const peak = d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    assert.ok(peak > 0.85 && peak <= 0.95, `peak ${peak}`);
  }
  const n = noiseLoop(8000, 2, seeded(3));
  let step = 0;
  for (let i = 1; i < n.length; i++) step = Math.max(step, Math.abs(n[i] - n[i - 1]));
  assert.ok(Math.abs(n[0] - n.at(-1)) <= step, "the loop point is no rougher than the noise itself");
});

function fakeContext() {
  const log = { sources: 0, stopped: 0, closed: 0 };
  const param = () => ({ value: 0, setTargetAtTime(v) { this.value = v; }, setValueAtTime(v) { this.value = v; }, exponentialRampToValueAtTime(v) { this.value = v; } });
  const node = (extra = {}) => ({ gain: param(), frequency: param(), Q: param(), playbackRate: param(), connect: (to) => to, start() { log.sources++; }, stop() { log.stopped++; }, ...extra });
  return {
    log, sampleRate: 8000, currentTime: 0, destination: {},
    createGain: () => node(), createBiquadFilter: () => node(), createBufferSource: () => node(), createOscillator: () => node(),
    createBuffer: (_, length) => ({ length, copyToChannel() {} }),
    resume: async () => {}, close: async () => { log.closed++; },
  };
}

test("the soundscape fades in, adds thunder on demand and frees its audio context", async () => {
  const ctx = fakeContext(), a = createAmbience(ctx);
  assert.equal(a.master.gain.value, 0, "silent until started");
  await a.start();
  assert.ok(a.master.gain.value > 0);
  a.set("storm", 25);
  const before = ctx.log.sources;
  a.thunder();
  assert.equal(ctx.log.sources, before + 1);
  a.stop();
  a.stop();
  await new Promise((r) => setTimeout(r, 700));
  assert.equal(a.master.gain.value, 0);
  assert.equal(ctx.log.closed, 1);
});
