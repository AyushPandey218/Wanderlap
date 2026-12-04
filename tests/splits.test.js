import { test } from "node:test";
import assert from "node:assert/strict";
import { splits } from "../src/screens/splits.js";

test("splits per km, with the leftover distance last", () => {
  // Steady 10 m/s: 1 km every 100 s; ride ends at 2.5 km.
  const s = Array.from({ length: 51 }, (_, i) => ({ t: i * 5, d: i * 50 }));
  const out = splits(s, 1000);
  assert.equal(out.length, 3);
  assert.deepEqual(out.map((x) => Math.round(x.seconds)), [100, 100, 50]);
  assert.equal(out[2].full, false);
  assert.equal(Math.round(out[2].meters), 500);
});
