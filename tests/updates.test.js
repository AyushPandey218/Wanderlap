import { test } from "node:test";
import assert from "node:assert/strict";
import { parseVersion, isNewer, releaseInfo } from "../src/lib/updates.js";

test("versions compare numerically", () => {
  assert.deepEqual(parseVersion("v1.10.2"), [1, 10, 2]);
  assert.equal(parseVersion("latest"), null);
  assert.ok(isNewer("v0.4.0", "0.3.9"));
  assert.ok(isNewer("0.10.0", "0.9.9"));
  assert.ok(!isNewer("v0.4.0", "0.4.0"));
  assert.ok(!isNewer("v0.3.1", "0.4.0"));
});

test("release info picks the APK and ignores drafts and pre-releases", () => {
  const rel = { tag_name: "v0.4.0", name: "Wanderlap 0.4.0", body: "- Updates", html_url: "https://github.com/x/y/releases/v0.4.0",
    assets: [{ name: "notes.txt", browser_download_url: "https://x/notes.txt", size: 1 }, { name: "Wanderlap-0.4.0.apk", browser_download_url: "https://x/a.apk", size: 9000000 }] };
  const info = releaseInfo(rel);
  assert.equal(info.version, "0.4.0");
  assert.equal(info.apk.url, "https://x/a.apk");
  assert.equal(releaseInfo({ ...rel, draft: true }), null);
  assert.equal(releaseInfo({ ...rel, prerelease: true }), null);
});
